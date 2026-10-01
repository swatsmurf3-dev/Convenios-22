// netlify/lib/prompt-gestor.mjs — el prompt del gestor (v423).
//
// El mensaje de cobranza de la ficha, escrito como lo escribe Angel. Salió
// de 13 rondas a ciegas (PLAN-MENSAJES.md): su mensaje de la ronda 11, las
// versiones que aprobó en la 12 y lo que pidió después —«el prompt bien
// estructurado, few shots, ángulos, para que siempre sean diferentes».
//
//   - La base va fija y se copia: su entrada, su presentación («gestor de
//     cobranza de Banco Azteca», sin Controla Mx: decisión suya), la cuenta
//     con el atraso y, si ya pasó su día de pago, el comprobante.
//   - Lo demás lo escribe el modelo en UNA oración, desde un ÁNGULO con
//     ejemplos en su voz (few-shot), y termina con uno de sus cierres. No
//     pregunta: ofrece pasar y el cliente decide.
//   - El ángulo y el cierre los escoge el código (no el modelo) con el número
//     de cliente y el día, y evitando los ángulos de sus dos últimos mensajes
//     (viajan como palancas 'gestor:<ángulo>'). El modelo de hoy ignora la
//     temperatura: la variedad tiene que venir de aquí.
//   - Lo revisa vGestor, en ia-guardrail.js: la base y el cierre tal cual, lo
//     del ángulo, que no pregunte y NO_DECIR_GESTOR_IA.
//
// Solo arma: cuándo se usa lo decide armarGestorIA (abajo) y el interruptor
// PROMPT_V3 de armar-prompt.mjs, con el prompt de siempre (armarCobranza)
// completo debajo. herramientas/prompt-gestor.mjs lo reexporta para las rondas.

import { NO_DECIR_GESTOR_IA, aislarContenidoNoConfiable } from '../../www/ia-guardrail.js';
import { nombrePilaIA, tratoIA, resolverSituacionV2, notaDiceSilencioIA } from '../../www/ia-nucleo.js';

const ZONA = 'America/Monterrey';

function ahoraLocal(ahora = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: ZONA, hour: 'numeric', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(ahora).map(x => [x.type, x.value]));
  return { hora: Number(p.hour) % 24, fecha: `${p.year}-${p.month}-${p.day}` };
}

// Como formatearMontoIA de ia-nucleo.js: el monto sale escrito como lo copia el modelo.
const dinero = n => '$' + Math.round(Number(n)).toLocaleString('es-MX');

// Los ángulos: lo que dice la oración libre. Cada uno trae en qué consiste y
// cómo lo escribe Angel. Los marcados «aprobado» salieron de sus rondas; los
// demás están escritos en su misma forma y se prueban en la ronda 13.
export const ANGULOS = [
  {
    id: 'recorrido', nombre: 'Ando en la zona',
    clave: /recorr/i, claveTxt: 'que andas (o vas a andar) recorriendo su zona',
    idea: 'Le dices que andas recorriendo su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy vas a estar recorriendo su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ejemplos: [
      'Actualmente me encuentro recorriendo la zona, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono',   // suyo, ronda 11
      'En este momento estoy recorriendo su zona, si tiene oportunidad de dar un abono o un parcial, puedo pasar a su domicilio por él',                       // aprobado, ronda 12
    ],
  },
  {
    id: 'parcial', nombre: 'Aunque sea un parcial',
    clave: /aunque\s+sea\s+(un\s+)?parcial|aunque\s+no\s+sea\s+completo/i, claveTxt: '«aunque sea un parcial» (o «aunque no sea completo»)',
    idea: 'Le dices que hoy andas trabajando por su zona y que, si le es posible dar algún abono, aunque sea un parcial, con gusto pasas a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy vas a andar trabajando por su zona y que, si le es posible dar algún abono, aunque sea un parcial, con gusto pasas a su domicilio a recibirlo.',
    ejemplos: [
      'Hoy ando trabajando por su zona, si le es posible dar algún abono, aunque sea un parcial, con gusto paso a su domicilio a recibirlo',                     // aprobado, ronda 12
      'El día de hoy estoy por su zona, si le es posible dar algo de su abono, aunque no sea completo, con gusto paso a su domicilio a recibirlo',
    ],
  },
  {
    id: 'aviso', nombre: 'Le aviso antes de pasar',
    clave: /avis/i, claveTxt: 'que le avisas antes de pasar',
    idea: 'Le dices que hoy vas a pasar por su zona y que quisiste avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y pasas a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy vas a pasar por su zona y que quisiste avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y pasas a su domicilio a recibirlo.',
    ejemplos: [
      'Hoy voy a pasar por su zona y quise avisarle antes, por si tiene la disponibilidad de dar algún abono o un parcial y paso a su domicilio a recibirlo',
      'Más tarde voy a andar por su zona y le aviso con tiempo, si tiene oportunidad de dar un abono o un parcial puedo pasar a su domicilio por él',
    ],
  },
  {
    id: 'saludo', nombre: 'Gusto en saludarlo',
    clave: /gusto\s+(en\s+)?saludar/i, claveTxt: 'empezar con el gusto de saludarlo',
    idea: 'Empiezas con gusto en saludarlo de nuevo, le dices que hoy andas por su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ideaFutura: 'Empiezas con gusto en saludarlo de nuevo, le dices que hoy vas a andar por su zona y que, si tiene la disponibilidad de dar algún abono o un parcial, puedes pasar a su domicilio a recibirlo.',
    ejemplos: [
      'Gusto en saludarlo nuevamente, hoy ando por su zona y si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibirlo',  // «Gusto en saludarlo nuevamente»: aprobado, ronda 9
      'Qué gusto saludarlo de nuevo, el día de hoy estoy recorriendo su zona, si tiene oportunidad de dar un abono o un parcial con gusto paso a su domicilio por él',
    ],
  },
  {
    id: 'programado', nombre: 'Lo tengo en mi visita de hoy',
    clave: /programad|en\s+mi\s+visita/i, claveTxt: 'que hoy lo tienes programado (o en tu visita)',
    idea: 'Le dices que hoy tienes programado pasar por su zona y que, si tiene oportunidad de dar un abono o un parcial, con gusto pasas a su domicilio a recibirlo.',
    ideaFutura: 'Le dices que hoy tienes programado pasar por su zona y que, si tiene oportunidad de dar un abono o un parcial, con gusto pasas a su domicilio a recibirlo.',
    ejemplos: [
      'Hoy tengo programado pasar por su zona, si tiene oportunidad de dar un abono o un parcial, con gusto paso a su domicilio a recibirlo',
      'El día de hoy lo tengo en mi visita, si tiene la disponibilidad de dar algún abono o un parcial puedo pasar a su domicilio a recibir su abono',
    ],
  },
];

// Sus cierres (ronda 11 y 12). Van al final de la misma oración.
// «Tarde» y «noche» son femeninos: «una excelente tarde», «buena noche».
export function cierres(hora) {
  const [un, buen, dia] = hora < 12 ? ['un', 'buen', 'día'] : hora < 19 ? ['una', 'buena', 'tarde'] : ['una', 'buena', 'noche'];
  return [
    `quedo pendiente de su respuesta, que tenga ${un} excelente ${dia}!!`,
    `quedo al pendiente de su respuesta, que tenga excelente ${dia}!`,
    `quedo pendiente de su respuesta, que tenga ${buen} ${dia}!`,
  ];
}

// Lo que no puede decir: la lista vive en ia-guardrail.js (la revisa vGestor).
export const NO_DECIR_GESTOR = NO_DECIR_GESTOR_IA;

function fnv(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
const diasDesde2026 = fecha => Math.floor((Date.parse(fecha + 'T12:00:00Z') - Date.parse('2026-01-01T12:00:00Z')) / 86400000);

// Qué ángulo y qué cierre le tocan a este cliente este día. Cada día avanza
// un ángulo (nunca repite el de ayer) y el cierre avanza aparte: con 5
// ángulos y 3 cierres la misma combinación vuelve cada 15 días. `evitar`: el
// ángulo del último mensaje, si se sabe.
export function elegirVariacion(c, { fecha, hora, evitar } = {}) {
  // Sin número de cliente, el nombre: con '' todos caerían en el mismo ángulo.
  const base = fnv(c.numCliente || c.nombre || '');
  const d = diasDesde2026(fecha);
  let a = (base + d) % ANGULOS.length;
  // `evitar`: uno o varios ángulos de los últimos mensajes a este cliente.
  const fuera = new Set([].concat(evitar || []).filter(Boolean));
  for (let k = 0; k < ANGULOS.length && fuera.has(ANGULOS[a].id); k++) a = (a + 1) % ANGULOS.length;
  const cs = cierres(hora);
  const k = ((base >>> 8) + d) % cs.length;
  return { angulo: ANGULOS[a], cierre: cs[k] };
}

export function promptGestor(c, { gestor, ahora, fecha: fechaFija, evitar, anteriores = [] } = {}) {
  const { hora, fecha: hoy } = ahoraLocal(ahora);
  const fecha = fechaFija || hoy;
  const saludo = hora < 12 ? 'buenos días' : hora < 19 ? 'buenas tardes' : 'buenas noches';
  const Saludo = saludo[0].toUpperCase() + saludo.slice(1);
  const trato = [c.trato, c.saludo].filter(Boolean).join(' ');
  const seguimiento = c.situacion === 'seguimiento';
  const { angulo, cierre } = elegirVariacion(c, { fecha, hora, evitar });
  const la = /^señor(a|ita)$/.test(c.trato || '');
  const aSuTrato = t => la ? t.replace(/\bsaludarlo\b/g, 'saludarla').replace(/\blo tengo\b/g, 'la tengo') : t;

  // Sin nombre seguro no se saluda por nombre (nombrePilaIA calla cuando no sabe).
  const conQuien = trato ? `, ${trato}` : '';
  const entrada = {
    normal: `Hola, ${saludo}${conQuien}.`,
    noPuede: `Hola, ${saludo}${conQuien}.`,
    noContesta: `${Saludo}${conQuien}, le escribo otra vez por su crédito de Banco Azteca.`,
    molesto: `${Saludo}${conQuien}, disculpe la molestia.`,
  }[c.tipo] || `Hola, ${saludo}${conQuien}.`;
  // Sin monto (casilla apagada o ruta sin cifra) y sin número, la base se
  // acomoda en vez de escribir un hueco (ronda 11: «Le escribo por su cuenta (…).»).
  const num = String(c.numCliente || '').trim();
  const monto = Number(c.monto) > 0 ? dinero(c.monto) : '';
  const yaEscribe = c.tipo === 'noContesta';   // la entrada ya dice «le escribo»
  // Con el chip «Días de atraso» y sin monto, los días (en seguimiento no llegan).
  const dias = Number(c.dias) > 0 ? Math.round(Number(c.dias)) : 0;
  const cuentaFrase = monto
    ? `Su cuenta${num ? ` (${num})` : ''} tiene un atraso de ${monto}.`
    : dias ? `Su cuenta${num ? ` (${num})` : ''} tiene ${dias} ${dias === 1 ? 'día' : 'días'} de atraso.`
    : (num ? (yaEscribe ? `Es por su cuenta (${num}).` : `Le escribo por su cuenta (${num}).`) : '');
  // La promesa incumplida de los últimos 30 días (opciones.acuerdo): una vez,
  // como hecho y sin atribuirle falta (las reglas de construirBloqueAcuerdoIA).
  const acFecha = String((c.acuerdo && c.acuerdo.fechaTxt) || '').trim();
  const acMonto = String((c.acuerdo && c.acuerdo.montoTxt) || '').trim();
  const acuerdoFrase = acFecha ? `El ${acFecha} quedamos en un abono${acMonto ? ` de ${acMonto}` : ''}.` : '';
  // «Teléfonos a incluir en el mensaje».
  const telFrase = String(c.telefono || '').trim() ? `Si gusta, también me puede marcar al ${String(c.telefono).trim()}.` : '';
  const fijas = [
    entrada,
    gestor ? `Mi nombre es ${gestor}, gestor de cobranza de Banco Azteca.` : 'Le escribe su gestor de cobranza de Banco Azteca.',
    ...(cuentaFrase ? [cuentaFrase] : []),
    ...(acuerdoFrase ? [acuerdoFrase] : []),
    ...(seguimiento ? ['Si ya pagó, me manda su comprobante por favor.'] : []),
    ...(telFrase ? [telFrase] : []),
  ];
  const situacion = seguimiento
    ? `Ya pasó su día de pago${c.diaPago ? ` (${String(c.diaPago).toLowerCase()})` : ''} y no ves su abono; puede que ya haya pagado. Hoy no estás en su zona todavía: lo de la zona va en futuro («hoy voy a…»).`
    : 'Hoy está en tu ruta: andas por su zona.';
  const como = {
    normal: 'Contesta normal.',
    noPuede: 'Le cuesta pagar: que se note que un parcial también está bien.',
    noContesta: 'No contestó tus últimos mensajes: no se lo reclames; que sea fácil contestarte.',
    molesto: 'Le molesta que le escriban: respetuoso y sin insistir.',
  }[c.tipo];

  const system = `## Quién eres
Eres ${gestor || 'el gestor'}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Le escribes por WhatsApp, desde tu teléfono, a un cliente que ya conoces.

## Qué buscas
Que hoy dé un abono, aunque sea un parcial. Sin presionar y sin preguntarle directo: le ofreces pasar a su domicilio y él decide.

## El cliente
- ${trato || 'El cliente'}.${num ? ` Cuenta ${num}.` : ''}${monto ? ` Atraso ${monto}.` : ''}
- ${situacion}
- ${como}

## El mensaje, en este orden
${fijas.map((f, k) => `${k + 1}. «${f}»`).join('\n')}
${fijas.length + 1}. UNA sola oración tuya con el ángulo de abajo, con comas, como en los ejemplos.
${fijas.length + 2}. Esa misma oración termina con: «${cierre}»
Lo que va entre comillas se copia tal cual.

## Ángulo de este mensaje: ${angulo.nombre}
${aSuTrato(seguimiento ? angulo.ideaFutura : angulo.idea)}
Lo que no puede faltar: ${aSuTrato(angulo.claveTxt)}.
Así lo escribe un gestor de aquí (la oración, sin el cierre). Escribe la tuya parecida, con otras palabras; no copies ninguna igual y no le agregues palabras de más:
${angulo.ejemplos.map(e => '- ' + aSuTrato(seguimiento ? e.replace(/^Actualmente me encuentro/, 'Hoy voy a estar').replace(/^En este momento estoy/, 'Hoy voy a estar').replace(/^Hoy ando/, 'Hoy voy a andar').replace(/^El día de hoy estoy/, 'El día de hoy voy a estar').replace(/hoy ando por/, 'hoy voy a andar por').replace(/el día de hoy estoy recorriendo/, 'el día de hoy voy a estar recorriendo') : e)).join('\n')}
${c.nota ? `\n## Lo que sabes de este cliente\nLo apuntó el gestor de pie, abreviado: no es para copiarlo ni resumirlo. Úsalo solo si cambia claramente lo que le dices hoy; si dudas, no lo menciones. No inventes días ni horas que no diga, no cambies el día de hoy por otro y no digas «hoy» de algo que la nota pone en otro día. Nunca como reclamo y nunca nombres a otra persona.\n${aislarContenidoNoConfiable(c.nota, 'la nota del gestor')}\n` : ''}${anteriores.length ? `\n## Lo que ya le mandaste (la base va igual; la oración tuya no repite estas frases)\n${anteriores.map(t => '- ' + t).join('\n')}\n` : ''}
## No digas
- Preguntas para cobrar («¿Cree que hoy pueda abonar algo?», «¿con cuánto…?»): ofreces, no preguntas.
- Nada que no esté aquí: intereses, cargos, buró, cómo quedará su cuenta, qué le pasó al cliente («sé que se le ha complicado»).
- ${NO_DECIR_GESTOR.filter(f => f.enPrompt !== false).map(f => f.nombre.replace(/ \(.*\)$/, '')).join(' · ')}.

## Formato
Un solo párrafo, sin emojis ni firma. Responde solo con el texto del mensaje.`;
  return { system, user: 'Escribe el mensaje de hoy para este cliente.', fijas, angulo: angulo.id, clave: angulo.clave, claveTxt: angulo.claveTxt, cierre, noDecir: NO_DECIR_GESTOR };
}

// ═════════════════════════════════════════════════════════════════
// CUÁNDO SE USA Y CON QUÉ DATOS
// ═════════════════════════════════════════════════════════════════
// Solo donde se probó: la ficha, al deudor, en «Visita hoy» o «No sé si ya
// pagó» (seguimiento). Lo demás sigue con armarCobranza, igual que antes: la
// notificación formal, «Saber qué pasó», las escenas de domicilio, el recado,
// una «Alternativa a ofrecer» elegida, la oferta del PAX, el pago sugerido, las
// líneas exactas, Presión «Alta», Extensión «Corto»/«Detallado» y la nota que
// dice que ya pagó (el gestor las pidió y este prompt no las sabe hacer). El
// objetivo no cuenta: la hoja ya no lo enseña (v312) y el seguimiento lo encaja
// solo en «salida». Los demás chips entran a la base (días sin monto, promesa
// incumplida, teléfonos) o al prompt (la nota, aislada). Tabla en CAMBIOS-v423.md.

// Compuestos que se dicen juntos (ronda 7: «señor Francisco», no «Francisco
// Javier»; pero «José Luis» o «María Guadalupe» sí van juntos).
const COMPUESTOS = new Set(['jose', 'juan', 'maria', 'ana']);
const sinAcentos = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function nombreParaSaludarIA(pila) {
  const t = String(pila || '').trim().split(/\s+/).filter(Boolean);
  if (!t.length) return '';
  if (t.length > 1 && COMPUESTOS.has(sinAcentos(t[0]))) {
    // «María de Lourdes»: la partícula no corta el nombre.
    return (t.length > 2 && /^(de|del)$/i.test(t[1])) ? t.slice(0, 3).join(' ') : t.slice(0, 2).join(' ');
  }
  return t[0];
}

// Lo que el gestor anotó en «detalles» y dice que le molesta que le escriban.
const MOLESTO_RX = /molest|enoj|grosero|de malas|no (le gusta|quiere) que le (escrib|mand|habl|busqu)/i;
// …o que dice que ya pagó (sin acentos: la nota viene como se escribe de pie).
const YA_PAGO_RX = /\bya (le )?(pago|abono|deposito|transfirio)\b|\bdice que (ya )?(pago|abono|deposito)\b|\b(pago|abono|deposito) (el|ayer|antier|hoy)\b|\bmando (el |su )?(comprobante|ticket|recibo)\b/;

/**
 * El caso del prompt a partir de la entrada de armarCobranza, o null si
 * este prompt no aplica y va el de siempre.
 */
export function casoGestorIA(entrada) {
  const e = entrada || {};
  if (e.tipo && e.tipo !== 'cobranza') return null;
  const o = e.opciones || {};
  const cliente = (e.cliente && typeof e.cliente === 'object') ? e.cliente : {};
  const mem = e.memoria || {};
  if ((o.variante || 'ficha') !== 'ficha') return null;
  if (String(o.relacion || 'deudor') !== 'deudor') return null;
  const arb = resolverSituacionV2({ etapa: o.etapa, objetivo: o.objetivo, presion: o.tono, extension: o.extension });
  if (arb.sit.v !== 'visita' && arb.sit.v !== 'seguimiento') return null;
  if (o.solucion && o.solucion !== 'auto') return null;
  if (String(o.oferta || '').trim() || Number(o.montoPropuesto) > 0 || Number(o.lineas) > 0) return null;
  // Presión «Alta» y Extensión «Corto» o «Detallado»: este prompt solo tiene la
  // medida y el tono que aprobó Angel; el de siempre sí sabe hacer esas.
  // Sin valor cuentan como en armarCobranza: «Media» y «Normal» (el árbitro deja el vacío vacío).
  if ((arb.presionEf || 'media') === 'alta' || (arb.extensionEf || 'normal') !== 'normal') return null;
  // La nota dice que ya pagó: el de siempre agradece y pide el comprobante; este
  // ofrecería pasar por un abono que quizá ya se hizo.
  const nota = String(o.contexto || '').trim();
  if (YA_PAGO_RX.test(sinAcentos(nota))) return null;

  const pila = nombrePilaIA(String(cliente.nombre || '').trim());
  const saludo = (pila.seguro && pila.pila) ? nombreParaSaludarIA(pila.pila) : '';
  const trato = saludo ? tratoIA(pila.pila) : '';
  // El monto que el gestor capturó del PAX, con la casilla encendida. El saldo
  // calculado es el total del convenio, no el atraso: no se escribe como atraso.
  const montoManual = Number(o.montoManual) > 0 ? Math.round(Number(o.montoManual)) : 0;
  const monto = (o.incluirMonto && montoManual > 0) ? montoManual : 0;
  const tipo = MOLESTO_RX.test(nota) ? 'molesto'
    // «No contestó» puede venir de la memoria o de la nota (la ayuda del campo lo promete).
    : (Number(mem.sinRespuesta) >= 2 || notaDiceSilencioIA(nota)) ? 'noContesta'
    : o.perfil === 'batallozo' ? 'noPuede'
    : 'normal';
  const ac = o.acuerdo;
  return {
    tipo, situacion: arb.sit.v, trato, saludo, nombre: String(cliente.nombre || ''),
    numCliente: String(cliente.numCliente || '').trim(), monto, diaPago: String(cliente.diaPago || ''),
    dias: Number(o.atraso) > 0 ? Math.round(Number(o.atraso)) : 0,
    acuerdo: (ac && ac.fechaTxt) ? { fechaTxt: String(ac.fechaTxt), montoTxt: String(ac.montoTxt || '') } : null,
    telefono: String(o.telefono || '').trim(), nota,
  };
}

// Lo que el gestor ya le mandó a esta persona, solo la parte libre (la base
// va igual cada vez y no se le puede pedir que no la repita).
function anterioresDesdeIA(misMensajes) {
  const out = [];
  for (const m of String(misMensajes || '').matchAll(/^· "(.*)"$/gm)) {
    const libre = m[1].replace(/^[\s\S]*?(?:atraso de \$[\d,.]+\.|por su cuenta \([^)]*\)\.|comprobante por favor\.)\s*/, '').trim();
    if (libre) out.push(libre);
  }
  return out.slice(-4);
}

export const PALANCA_GESTOR_IA = 'gestor:';

/**
 * Los prompts de este camino, con la forma que devuelve armarCobranza, o null
 * si no aplica. `gestor` viaja a la revisión (opciones.gestor → vGestor).
 */
export function armarGestorIA(entrada, { ahora } = {}) {
  const c = casoGestorIA(entrada);
  if (!c) return null;
  const o = entrada.opciones || {};
  const mem = entrada.memoria || {};
  const evitar = (Array.isArray(mem.palancasGastadas) ? mem.palancasGastadas : [])
    .filter(p => typeof p === 'string' && p.startsWith(PALANCA_GESTOR_IA)).map(p => p.slice(PALANCA_GESTOR_IA.length));
  const p = promptGestor(c, { gestor: String(o.nombreGestor || '').trim(), ahora, evitar, anteriores: anterioresDesdeIA(mem.misMensajes) });
  return {
    systemPrompt: p.system, userPrompt: p.user,
    palancas: [PALANCA_GESTOR_IA + p.angulo],
    gestor: { v: 1, angulo: p.angulo, fijas: p.fijas, cierre: p.cierre,
              clave: p.clave.source, claveFlags: p.clave.flags, claveTxt: p.claveTxt, tipo: c.tipo,
              // Las cifras que la base trae y la receta de la ficha no conoce: el
              // teléfono entero y por grupos (vCifras lee «834 160 0611» como tres).
              cifrasExtra: c.telefono ? [c.telefono, ...String(c.telefono).split(/\D+/).filter(Boolean)] : [] },
  };
}
