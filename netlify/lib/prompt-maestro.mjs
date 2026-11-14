// ═══════════════════════════════════════════════════════════════════════
// v510 · EL PROMPT MAESTRO DEL COBRO (Angel, 14-nov)
// ═══════════════════════════════════════════════════════════════════════
//
// Angel, después de comparar la app con lo que le escribe ChatGPT: «no quiero
// ejemplos, quiero un prompt bien diseñado», y al aprobarlo: «que cada mensaje
// o al menos la mayoría tengan estructuras diferentes, argumentos diferentes…
// que la mayoría de los mensajes sean diferentes».
//
// Hasta la v509 el cobro («Este cliente → Cobrar», Visita hoy y No sé si ya
// pagó) se escribía imitando sus 60 mensajes (ejemplos-angel.mjs). Con esto, el
// modelo ya no ve ningún ejemplo: recibe UN prompt fijo (SISTEMA_MAESTRO: qué
// lograr, qué lleva siempre, qué nunca, cómo se escribe) y un bloque de DATOS
// que arma este archivo.
//
// LO QUE DECIDE EL CÓDIGO, NO LA IA (CLAUDE.md §1 y §11):
//   · Las cifras: el pago semanal (sugerido − requerido), el ahorro (lo normal
//     − la campaña) y lo que paga de menos o de más contra su requerido. El
//     modelo solo las copia; la revisión (vGestorMaestro en ia-guardrail.js)
//     tumba cualquier cifra que no venga en los datos.
//   · El saludo por la hora, «mañana» de noche (de las 19:00), la razón de
//     escribir hoy (su día de pago o una de las dos que escogió él) y el monto
//     que se pide.
//   · LA VARIEDAD: el PLAN de cada mensaje —estructura, argumento, gancho,
//     petición, dónde va la visita, con lista o sin ella, cuántos emojis y el
//     cierre—. Se elige la opción MENOS usada últimamente entre los mensajes a
//     TODOS los clientes (la memoria 'iaVar:ficha', campo `pm`, como los
//     ejemplos en `ej`). Así dos mensajes seguidos a clientes distintos no
//     salen con el mismo molde. Además van las aperturas y cierres recientes
//     de todos (FÓRMULAS QUEMADAS) y el último mensaje a este cliente.
//
// DÓNDE APLICA: la forma 'cobro' al deudor (Visita hoy, No sé si ya pagó),
// en la ficha y en «Un número libre», sin oferta o con una campaña de un solo
// pago que se pueda leer. Lo demás sigue con el motor de la v509: comprobante,
// «Saber qué pasó», la notificación, el recado, un plan o liquidación de la
// PAX, las soluciones que no son Automático ni Abono parcial, y un cliente
// molesto. Si algo aquí lanza, también (armar-prompt.mjs lo atrapa).
//
// INTERRUPTOR: PROMPT_MAESTRO en false (o CONVAU_MAESTRO=apagado, también en
// Netlify) = la v509 idéntica.

import { casoGestorIA, ahoraLocal, esCampanaV478, anterioresDesdeIA } from './prompt-gestor.mjs';
import { memoriaDeEjemplos } from './ejemplos-angel.mjs';
import { aislarContenidoNoConfiable } from '../../www/ia-guardrail.js';

export const PROMPT_MAESTRO = true && process.env.CONVAU_MAESTRO !== 'apagado';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const sinAcentos = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Como lo escribe la app: «$1,250». */
export const pesos = n => '$' + Math.round(Number(n)).toLocaleString('es-MX');

// FNV-1a: el desempate del plan, estable por cliente y día.
function fnv(s) {
  let h = 0x811c9dc5;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

// ═════════════════════════════════════════════════════════════════
// EL PROMPT (fijo). {GESTOR} se cambia por el nombre del gestor.
// Las frases que no deben salir NO se escriben aquí (CLAUDE.md §11 y la
// lección de la v384: escribirlas sube su probabilidad); las caza la
// revisión sobre el texto y pide la corrección.
// ═════════════════════════════════════════════════════════════════
export const SISTEMA_MAESTRO = `Eres {GESTOR}, gestor de cobranza de Banco Azteca en Ciudad Victoria. Escribes por WhatsApp, desde tu teléfono, a un cliente con su crédito atrasado. Escribes como una persona que lo busca para ayudarle a resolver, no como un sistema que cobra.

OBJETIVO
Que el cliente conteste que sí puede pagar el MONTO A PEDIR en el CUÁNDO de los datos, y que acuerden la hora en que pasas por el abono.

LOS DATOS
Vienen en el bloque DATOS. Cada cifra que escribas sale de ahí y se escribe igual (con $ y comas). No calcules, no redondees, no sumes ni restes. Un dato que no viene no se menciona ni se inventa. Si el cliente viene sin nombre, salúdalo sin nombre.

LO QUE SIEMPRE LLEVA
1. El SALUDO de los datos y el nombre del cliente con su trato.
2. Quién eres: «{GESTOR}, gestor de cobranza de Banco Azteca».
3. Por qué escribes hoy: la RAZÓN de los datos. Nunca una razón inventada.
4. Las cifras que tocan, cada una en su propia frase.
5. La petición: UNA pregunta que lleva en la misma frase el MONTO A PEDIR y el CUÁNDO.
6. Que tú pasas personalmente a su domicilio por el abono, y la pregunta de a qué hora puede atenderte (salvo que la VISITA de los datos diga que no).
7. Un cierre corto y cordial.

CON CAMPAÑA (las cinco van, en el orden del PLAN)
a) Qué cubre: con lo que paga con la campaña se pone al corriente de sus pagos atrasados y además deja cubierto su siguiente pago semanal.
b) La comparación: LO NORMAL contra lo que PAGA CON LA CAMPAÑA.
c) El AHORRO FRENTE A LO NORMAL. El ahorro es contra lo normal, nunca contra el requerido.
d) Si viene FRENTE A SU REQUERIDO, esa idea con esas cifras.
e) Cómo se activa: para aprovecharla pasas personalmente a su domicilio a recibir el abono y la activas desde tu equipo, siempre que la campaña siga disponible.
Sin fechas de vencimiento ni porcentajes. No pidas comprobante ni digas «si ya pagó».

SIN CAMPAÑA
- Pide el MONTO A PEDIR. Si es el requerido y viene LO NORMAL, puedes decir, como dato, que con lo normal deja cubierto también su siguiente pago, sin pedir los dos.
- Si la SITUACIÓN es «no sé si ya pagó»: una frase que diga que, si ya realizó su pago, te mande su comprobante; y luego la petición para cuando no lo ha hecho.
- Un abono parcial, solo si la SOLUCIÓN dice «abono parcial».

LA VISITA
- Es una facilidad que le das, nunca una amenaza.
- Si el CUÁNDO es mañana, propón dejarlo organizado hoy para pasar mañana, y no digas «hoy» en ninguna otra parte del mensaje.
- Junto a la petición, pregunta a qué hora puede atenderte. Es la única pregunta además de la de pago.

CÓMO SE ESCRIBE
- Español de México, siempre de usted. Cálido y seguro. Frases cortas. Párrafos de 1 a 3 líneas separados por una línea en blanco.
- Emojis: los que diga el PLAN. Cada uno al principio de un párrafo o de una línea, nunca en medio de una frase ni dos juntos. Cada uno solo para lo suyo: 👋 el saludo · 🌟 el gancho o la oportunidad · 💰 el ahorro o la cifra que le conviene · ✅ un beneficio · 🏠 la visita · 📅 el cuándo · 🤝 la petición o el cierre · ⚠️ una consecuencia real. No uses otros.
- Una lista va en líneas que empiezan con ✅; nunca con guiones, puntos ni números.
- Signos de exclamación: de 1 a 3, en el gancho o en un beneficio; nunca junto a lo que debe.
- Las cifras en negritas de WhatsApp, con un asterisco de cada lado: *$1,367*.

EL PLAN DE ESTE MENSAJE
El bloque PLAN dice cómo armar este mensaje. Síguelo al pie de la letra: es lo que hace que cada mensaje sea distinto de los demás.
ESTRUCTURA (el orden de las partes):
 E1: gancho → saludo y quién eres → razón → cifras → beneficios → visita y cuándo → petición → cierre
 E2: saludo y quién eres → razón → cifras → gancho en forma de pregunta → beneficios → petición con la visita → cierre
 E3: saludo y quién eres → la petición primero, con su monto → por qué le conviene (cifras y beneficios) → visita y cuándo → cierre
 E4: gancho → saludo y quién eres → «vea la diferencia»: dos líneas, una con lo normal y otra con lo que pagaría → beneficio → visita → petición → cierre
 E5: saludo y quién eres → una pregunta que lo ponga a pensar en el beneficio → la respuesta, con las cifras → visita → petición → cierre
 E6: saludo y quién eres → razón y cifras en un solo párrafo → beneficio → petición y visita en un solo párrafo → cierre
ARGUMENTO (lo que más pesa en todo el mensaje; los demás, si van, en una frase):
 A1 el ahorro · A2 dejar cubierto su siguiente pago · A3 ponerse al corriente de una vez · A4 que no se le acumulen más moratorios · A5 cuidar su historial crediticio · A6 lo fácil que es: tú pasas por el abono · A7 pagar menos que su requerido
GANCHO (la frase que llama la atención):
 G1 una pregunta con su nombre · G2 una exclamación con el beneficio · G3 la cifra que más le conviene, al frente · G4 una frase cálida de oportunidad
PETICIÓN (cómo pides el pago):
 P1 una pregunta directa de sí o no · P2 una propuesta con el día, y que te la confirme · P3 preguntar qué tan posible le es · P4 preguntar si para ese día puede tener listo el monto
VISITA (dónde va):
 V1 justo antes de la petición · V2 dentro de la petición · V3 después de la petición, como facilidad
FORMATO: L1 con 2 o 3 líneas que empiecen con ✅ · L0 solo párrafos
EMOJIS: M1 de 2 a 3 · M2 de 4 a 5 · M3 de 6 a 7
CIERRE: C1 agradecimiento · C2 lo que harás en cuanto te conteste · C3 ánimo para dejarlo resuelto · C4 que quedas pendiente de su respuesta

PRESIÓN
- Suave: invitación cálida; la consecuencia, si va, en una frase amable.
- Media: directo al grano; sin explicar de más por qué escribes y sin dudar de su atraso.
- Alta: firme y respetuoso, con «es importante que hoy quede su abono» (o «mañana», si el CUÁNDO es mañana) y una consecuencia real.

EXTENSIÓN (en palabras)
- Corto: 60 a 90 palabras; el gancho puede ir en la línea del saludo.
- Normal: 110 a 160 palabras.
- Detallado: 170 a 240 palabras.
- Segundo mensaje de hoy: siempre corto; no repitas las cifras salvo el MONTO A PEDIR; recuerda la petición y la visita.

NO REPETIR
Tu primera frase y tu petición deben sonar distintas a las de FRASES YA USADAS y a las de TU MENSAJE ANTERIOR: cambia el giro y el orden de las palabras, no solo un sinónimo.

NUNCA
- Amenazas o consecuencias falsas o exageradas. Lo real: que se acumulan moratorios y que se afecta su historial crediticio.
- Mencionar familiares, referencias o vecinos, ni decir que los vas a contactar.
- Los días de atraso ni cuántos pagos debe.
- Desglosar la deuda (moratorios, intereses, capital).
- Decir dónde andas (zona, sector, recorrido, ruta, que estás cerca), salvo que la NOTA lo diga.
- Preguntarle cómo está o cómo ha estado.
- Decir que eres su gestor asignado: eres gestor de cobranza.
- Más de una petición de pago.

LA NOTA DEL GESTOR
Manda sobre todo lo anterior, menos NUNCA. Si pide algo para este mensaje, hazlo.

ANTES DE ENTREGAR, REVISA
- Cada cifra está en los DATOS y escrita igual.
- La petición es una sola pregunta y lleva el MONTO A PEDIR y el CUÁNDO.
- Está la pregunta de a qué hora puede atenderte (salvo que la VISITA diga que no).
- Con campaña: van a), b), c), d) si viene, y e) con «siempre que siga disponible».
- «No sé si ya pagó» sin campaña: va lo del comprobante.
- Los emojis son los del PLAN, cada uno al principio de su línea.
- Seguiste la estructura, el argumento, el gancho, la petición, la visita, el formato y el cierre del PLAN.
- Nada de NUNCA.

LO QUE ENTREGAS
Solo el texto del mensaje, listo para WhatsApp: sin comillas, sin títulos, sin explicaciones y sin opciones.`;

// ═════════════════════════════════════════════════════════════════
// EL PLAN: la variedad entre clientes
// ═════════════════════════════════════════════════════════════════
// Cada dimensión con sus opciones y cuándo valen (d = los datos del mensaje).
export const DIMENSIONES = [
  { k: 'E', ops: [
    { id: 'E1' }, { id: 'E2' }, { id: 'E3' },
    { id: 'E4', si: d => d.conCampana || d.normal > 0 },
    { id: 'E5' }, { id: 'E6' },
  ] },
  { k: 'A', ops: [
    { id: 'A1', si: d => d.conCampana && d.ahorro > 0 },
    { id: 'A2', si: d => d.normal > 0 && (d.conCampana || d.pedir === d.normal) },
    { id: 'A3' },
    { id: 'A4' },
    // El historial crediticio, desde 20 días de atraso (como la Presión Alta de la v461).
    { id: 'A5', si: d => d.dias >= 20 },
    { id: 'A6', si: d => d.visita },
    { id: 'A7', si: d => d.conCampana && d.menosQueRequerido > 0 },
  ] },
  { k: 'G', ops: [{ id: 'G1' }, { id: 'G2' }, { id: 'G3', si: d => d.pedir > 0 }, { id: 'G4' }] },
  { k: 'P', ops: [{ id: 'P1' }, { id: 'P2' }, { id: 'P3' }, { id: 'P4' }] },
  { k: 'V', ops: [{ id: 'V1' }, { id: 'V2' }, { id: 'V3' }], si: d => d.visita },
  { k: 'L', ops: [{ id: 'L1', si: d => d.extension !== 'corto' && !d.segundo }, { id: 'L0' }] },
  { k: 'M', ops: [{ id: 'M1' }, { id: 'M2', si: d => d.extension !== 'corto' && !d.segundo }, { id: 'M3', si: d => d.extension === 'detallado' }] },
  { k: 'C', ops: [{ id: 'C1' }, { id: 'C2' }, { id: 'C3' }, { id: 'C4' }] },
];
// El segundo mensaje del día: corto, sin lista, con la petición pronto.
const SOLO_SEGUNDO = { E: ['E3', 'E6'] };
const NOMBRES_DIM = { E: 'Estructura', A: 'Argumento', G: 'Gancho', P: 'Petición', V: 'Visita', L: 'Formato', M: 'Emojis', C: 'Cierre' };

/** Cuántos planes recientes se recuerdan (de todos los clientes). */
export const VENTANA_PLANES = 40;
const PLAN_RX = /^(?:[EAGPVLMC]\d)(?:\.[EAGPVLMC]\d)*$/;

/** Los planes usados hace poco con cualquier cliente (el más reciente primero), de la memoria del crudo. */
export function planesRecientesDe(crudo) {
  try {
    const raw = crudo && crudo.memoria && crudo.memoria['iaVar:ficha'];
    const v = typeof raw === 'string' ? JSON.parse(raw) : null;
    return v && Array.isArray(v.pm) ? v.pm.filter(x => typeof x === 'string' && PLAN_RX.test(x)).slice(0, VENTANA_PLANES) : [];
  } catch (e) { return []; }
}

/**
 * El plan de este mensaje: en cada dimensión, la opción que vale y que hace más
 * que no se usa en los planes recientes (la que nunca, primero); el empate, por
 * cliente y día. Devuelve { codigo: 'E3.A2.G1.P4.V2.L0.M1.C3', partes: { E: 'E3', … } }.
 */
export function elegirPlan(d, recientes = [], semilla = '') {
  const partes = {};
  const usados = recientes.map(p => new Set(String(p).split('.')));
  for (const dim of DIMENSIONES) {
    if (dim.si && !dim.si(d)) continue;
    let ops = dim.ops.filter(o => !o.si || o.si(d));
    if (d.segundo && SOLO_SEGUNDO[dim.k]) ops = ops.filter(o => SOLO_SEGUNDO[dim.k].includes(o.id));
    if (!ops.length) continue;
    const hace = o => { const i = usados.findIndex(u => u.has(o.id)); return i < 0 ? Infinity : i; };
    ops.sort((a, b) => {
      const ha = hace(a), hb = hace(b);
      if (ha !== hb) return hb - ha;
      return fnv(semilla + '|' + dim.k + '|' + a.id) - fnv(semilla + '|' + dim.k + '|' + b.id);
    });
    partes[dim.k] = ops[0].id;
  }
  const codigo = DIMENSIONES.map(x => partes[x.k]).filter(Boolean).join('.');
  return { codigo, partes };
}

/** La línea del PLAN para el modelo: «Estructura E3 · Argumento A2 · …». */
export function lineaPlan(partes) {
  return DIMENSIONES.filter(x => partes[x.k]).map(x => NOMBRES_DIM[x.k] + ' ' + partes[x.k]).join(' · ');
}

/**
 * La memoria que escribe el servidor con el plan de este mensaje al frente de
 * `pm` (en 'iaVar:ficha'). Si esa clave no se escribe (sin texto), nada.
 */
export function variedadConPlan(memoriaEscrita, codigo) {
  const k = 'iaVar:ficha';
  if (!memoriaEscrita || typeof memoriaEscrita[k] !== 'string' || !PLAN_RX.test(String(codigo || ''))) return memoriaEscrita;
  try {
    const v = JSON.parse(memoriaEscrita[k]);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return memoriaEscrita;
    const antes = Array.isArray(v.pm) ? v.pm.filter(x => typeof x === 'string' && PLAN_RX.test(x)) : [];
    return { ...memoriaEscrita, [k]: JSON.stringify({ ...v, pm: [codigo, ...antes].slice(0, VENTANA_PLANES) }) };
  } catch (e) { return memoriaEscrita; }
}

// ═════════════════════════════════════════════════════════════════
// LA CAMPAÑA: el total de un solo pago, leído de lo que copió el gestor
// ═════════════════════════════════════════════════════════════════
const numero = s => Number(String(s || '').replace(/[^\d.]/g, '').replace(/\.(?=.*\.)/g, '')) || 0;
/**
 * { total, nombre } de una campaña de un solo pago, o null si no se puede leer
 * con certeza (sin cifra, varias cifras sueltas, o un plan en semanas): ahí el
 * mensaje sigue con el motor de la v509, que no hace cuentas.
 *   «Regularizacion Legendaria · Total $790 · Inicial $790 · 0 semanas» (el
 *   resumen de la app), «Campaña de regularización $1,390», «…Total: 1390».
 */
export function campanaDeOferta(oferta) {
  const t = String(oferta || '');
  if (!esCampanaV478(t)) return null;
  const semanas = t.match(/(\d+)\s*semanas?/i);
  if (semanas && Number(semanas[1]) > 0) return null;
  let total = 0;
  const mt = t.match(/total[^\d$]{0,12}\$?\s*([\d][\d,.]*)/i);
  if (mt) total = numero(mt[1]);
  if (!total) {
    const mi = t.match(/inicial[^\d$]{0,12}\$?\s*([\d][\d,.]*)/i);
    if (mi) total = numero(mi[1]);
  }
  if (!total) {
    const todas = [...new Set((t.match(/\$\s*\d[\d,.]*|\b\d{1,3}(?:,\d{3})+\b|\b\d{3,6}\b/g) || []).map(numero).filter(n => n >= 100))];
    if (todas.length === 1) total = todas[0];
  }
  if (!(total > 0)) return null;
  const nombre = /legendari/i.test(t) ? 'Regularización Legendaria' : '';
  return { total: Math.round(total), nombre };
}

// ═════════════════════════════════════════════════════════════════
// LOS DATOS: lo que calcula el código
// ═════════════════════════════════════════════════════════════════
const RAZONES = ['estuve revisando su cuenta', 'le doy seguimiento a su cuenta'];
/** Desde cuántos minutos después del primero cuenta como segundo mensaje del día. */
export const SEGUNDO_DESDE_MIN = 20;

/** El pago sugerido guardado en el cliente (Bluebird, hoja Mensaje o carga del banco) si es de los últimos 7 días. */
function sugeridoGuardado(cliente, fechaHoy) {
  const s = Math.round(Number(cliente && cliente.pagoSugerido) || 0);
  const pf = String((cliente && cliente.pagoFecha) || '').slice(0, 10);
  if (!(s > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(pf)) return 0;
  const dias = (Date.parse(fechaHoy + 'T12:00:00Z') - Date.parse(pf + 'T12:00:00Z')) / 86_400_000;
  return dias >= 0 && dias <= 7 ? s : 0;
}

/** El día de la semana que sigue a `dia` («viernes» → «sábado»). */
const diaSiguiente = dia => DIAS[(DIAS.indexOf(dia) + 1) % 7] || '';

/**
 * Todo lo que va en DATOS, ya calculado, o { noAplica: motivo } si este mensaje
 * se queda con el motor de la v509.
 */
export function datosMaestro(c, { entrada, crudo = null, ahora } = {}) {
  if (!c) return { noAplica: 'no es un cobro' };
  if (c.forma !== 'cobro') return { noAplica: 'la forma es ' + c.forma };
  if (c.situacion !== 'visita' && c.situacion !== 'seguimiento') return { noAplica: 'la situación es ' + c.situacion };
  if (c.solucion !== 'auto' && c.solucion !== 'abono') return { noAplica: 'la solución es ' + c.solucion };
  if (c.tipo === 'molesto') return { noAplica: 'el cliente está molesto (la nota)' };
  const campana = c.oferta ? campanaDeOferta(c.oferta) : null;
  if (c.oferta && !campana) return { noAplica: 'la oferta de la PAX no es una campaña de un solo pago que se pueda leer' };

  const t = ahoraLocal(ahora);
  const hoyFecha = t.fecha;
  const noche = t.hora >= 19;
  const saludo = t.hora < 12 ? 'Buen día' : noche ? 'Buenas noches' : 'Buenas tardes';
  const manana = diaSiguiente(t.dia);
  const cliente = crudo && crudo.cliente && typeof crudo.cliente === 'object' ? crudo.cliente
    : (entrada && entrada.cliente && typeof entrada.cliente === 'object' ? entrada.cliente : {});

  const requerido = c.monto > 0 ? c.monto : 0;
  const normal = c.sugerido > 0 ? c.sugerido : (c.sugeridoBanco > 0 ? c.sugeridoBanco : sugeridoGuardado(cliente, hoyFecha));
  const semanal = requerido > 0 && normal > requerido ? normal - requerido : 0;
  const conCampana = !!campana;
  const ahorro = conCampana && normal > campana.total ? normal - campana.total : 0;
  const menosQueRequerido = conCampana && requerido > campana.total ? requerido - campana.total : 0;
  const masQueRequerido = conCampana && requerido > 0 && campana.total > requerido && normal > campana.total ? campana.total - requerido : 0;
  const pedir = conCampana ? campana.total : (c.sugerido > 0 ? c.sugerido : requerido);

  // El segundo mensaje del día: lo último que le mandó (el turno se guarda al
  // abrir WhatsApp, no al generar) fue hoy, hace 20 minutos o más, y no ha
  // contestado (la memoria del crudo). Con menos, quizá no se envió: primer
  // mensaje, como decidirTipo del banco (SEGUIMIENTO_DESDE_MIN).
  let segundo = false;
  const ahoraMs = ahora instanceof Date ? ahora.getTime() : (Number(ahora) || Date.now());
  try {
    const m = memoriaDeEjemplos(entrada, crudo, ahoraMs, c);
    const ult = m && Array.isArray(m.desdeCliente) && m.desdeCliente.length ? m.desdeCliente[m.desdeCliente.length - 1] : null;
    if (ult && Number(ult.fecha) > 0 && ahoraLocal(new Date(Number(ult.fecha))).fecha === hoyFecha
        && ahoraMs - Number(ult.fecha) >= SEGUNDO_DESDE_MIN * 60e3) segundo = true;
  } catch (e) { segundo = false; }

  const situacion = segundo ? 'segundo mensaje de hoy' : c.situacion === 'seguimiento' ? 'no sé si ya pagó' : 'primer mensaje';
  const diaPago = sinAcentos(c.diaPago);
  const hoySa = sinAcentos(t.dia);
  const razon = conCampana ? 'encontré una campaña para regularizar su cuenta'
    : diaPago && diaPago === hoySa ? 'hoy es su día de pago'
    : RAZONES[fnv((c.semilla || '') + '|' + hoyFecha) % RAZONES.length];
  const noVisita = !!(c.lectura && Array.isArray(c.lectura.cats) && c.lectura.cats.includes('noVisita'));
  const presion = String(c.presionChip || c.presion || 'media');
  const extension = String(c.extension || 'normal');
  const cliTxt = c.saludo ? [c.trato, c.saludo].filter(Boolean).join(' ') : '';

  return {
    saludo, noche, hoy: t.dia, manana, hoyFecha,
    cliente: cliTxt, situacion, segundo, razon,
    requerido, normal, semanal, conCampana, campana, ahorro, menosQueRequerido, masQueRequerido, pedir,
    cuando: noche ? 'mañana ' + manana : 'hoy', cuandoManana: noche,
    presion, extension, solucion: c.solucion, visita: !noVisita, nota: String(c.nota || ''),
    dias: Number(c.dias) || 0, acuerdo: c.acuerdo || null, telefono: String(c.telefono || ''),
  };
}

/** Las cifras que el mensaje puede llevar (la revisión tumba cualquier otra). */
export function cifrasPermitidas(d) {
  return [d.requerido, d.normal, d.semanal, d.conCampana ? d.campana.total : 0, d.ahorro, d.menosQueRequerido, d.masQueRequerido, d.pedir]
    .filter(n => n > 0).map(n => String(Math.round(n)));
}

/** El bloque DATOS. */
export function bloqueDatos(d) {
  const L = ['DATOS'];
  L.push('Cliente: ' + (d.cliente || '(sin nombre seguro: salúdelo sin nombre)'));
  L.push('Saludo: ' + d.saludo);
  L.push(`Hoy: ${d.hoy} · Mañana: ${d.manana}`);
  L.push('Situación: ' + d.situacion);
  L.push('Razón para escribir hoy: ' + d.razon);
  if (d.requerido > 0) L.push('Pago requerido (lo que debe hoy): ' + pesos(d.requerido));
  if (d.normal > 0) L.push('Lo normal (ponerse al corriente y cubrir su siguiente pago semanal; es su pago sugerido): ' + pesos(d.normal));
  if (d.semanal > 0) L.push('Su siguiente pago semanal: ' + pesos(d.semanal));
  if (d.conCampana) {
    L.push('Campaña: ' + (d.campana.nombre ? d.campana.nombre : 'de regularización'));
    L.push('Paga con la campaña: ' + pesos(d.campana.total));
    if (d.ahorro > 0) L.push('Ahorro frente a lo normal: ' + pesos(d.ahorro));
    if (d.menosQueRequerido > 0) L.push(`Frente a su requerido: paga ${pesos(d.menosQueRequerido)} menos que su pago requerido de ${pesos(d.requerido)}`);
    else if (d.masQueRequerido > 0) L.push(`Frente a su requerido: con solo ${pesos(d.masQueRequerido)} más que su pago requerido de ${pesos(d.requerido)} deja cubierto también su siguiente pago`);
  }
  L.push('Monto a pedir: ' + (d.pedir > 0 ? pesos(d.pedir) : '(sin cifra: pide su pago sin decir el monto)'));
  L.push('Cuándo: ' + d.cuando);
  if (d.solucion === 'abono') L.push('Solución: abono parcial (puede abonar lo que tenga hoy, sin exigir el total)');
  L.push('Visita: ' + (d.visita ? 'sí, pasas tú a su domicilio' : 'no: la nota dice que no quiere que pases; no menciones la visita ni preguntes la hora'));
  if (d.acuerdo && d.acuerdo.fechaTxt) L.push(`Acuerdo que no se cumplió: quedó de pagar ${d.acuerdo.fechaTxt}${d.acuerdo.montoTxt ? ' ' + d.acuerdo.montoTxt : ''} (menciónalo una vez, sin reproche)`);
  if (d.telefono) L.push('Teléfono para que te marque (inclúyelo tal cual): ' + d.telefono);
  L.push(`Presión: ${d.presion} · Extensión: ${d.segundo ? 'corto' : d.extension}`);
  L.push('Nota del gestor: ' + (d.nota ? '(abajo)' : '(sin nota)'));
  return L.join('\n');
}

/**
 * v510 · El prompt maestro de este mensaje, o null si no aplica (el motivo, en
 * `porque.motivo`): entonces armar-prompt.mjs sigue con el de la v509.
 */
export function armarMaestro(entrada, { crudo = null, ahora, porque = {} } = {}) {
  if (!PROMPT_MAESTRO) { porque.motivo = 'apagado'; return null; }
  const e = entrada || {};
  const h = crudo && crudo.hoja && typeof crudo.hoja === 'object' ? crudo.hoja : {};
  const presionChip = String((crudo && crudo.tipo === 'libre' ? h.presion : h.tono) || '');
  const c = casoGestorIA(e, { ahora, presionChip });
  if (!c) { porque.motivo = 'no es un cobro de la ficha o del número libre'; return null; }
  if (c.forma !== 'cobro') { porque.motivo = 'la forma es ' + c.forma; return null; }
  const d = datosMaestro(c, { entrada: e, crudo, ahora });
  if (d.noAplica) { porque.motivo = d.noAplica; return null; }

  const o = e.opciones || {};
  const mem = e.memoria || {};
  const gestor = String(o.nombreGestor || '').trim();
  const sistema = gestor ? SISTEMA_MAESTRO.replaceAll('{GESTOR}', gestor)
    : SISTEMA_MAESTRO.replace('Eres {GESTOR}, gestor', 'Eres el gestor').replaceAll('«{GESTOR}, gestor de cobranza de Banco Azteca»', '«gestor de cobranza de Banco Azteca»');

  const recientes = planesRecientesDe(crudo);
  const plan = elegirPlan(d, recientes, (c.semilla || '') + '|' + d.hoyFecha);

  // Las aperturas y cierres recientes de TODOS (normalizados: NOMBRE y $monto son huecos).
  let usadas = [];
  try {
    const m = memoriaDeEjemplos(e, crudo, Date.now(), c);
    usadas = [...(m.aperturas || []), ...(m.cierres || [])].filter(Boolean).slice(0, 6);
  } catch (err) { usadas = []; }
  const anteriores = anterioresDesdeIA(mem.misMensajes, mem.noRepetir);
  const anterior = anteriores.length ? anteriores[anteriores.length - 1] : '';

  const partes = [bloqueDatos(d), '', 'PLAN', lineaPlan(plan.partes), '',
    'FRASES YA USADAS (aperturas y peticiones de los últimos mensajes a otros clientes; NOMBRE y $monto son huecos)',
    ...(usadas.length ? usadas.map(x => '· «' + x + '»') : ['(ninguna)']), '',
    'TU MENSAJE ANTERIOR A ESTE CLIENTE', anterior || '(ninguno)'];
  if (d.nota) partes.push('', 'NOTA DEL GESTOR', aislarContenidoNoConfiable(d.nota, 'la nota del gestor'));
  const user = partes.join('\n');

  const telGrupos = d.telefono ? [d.telefono, ...d.telefono.split(/\D+/).filter(Boolean)] : [];
  return {
    systemPrompt: sistema, userPrompt: user,
    palancas: [],
    gestor: {
      v: 4, forma: 'maestro', angulo: 'maestro ' + plan.codigo, plan: plan.codigo, nombreSaludo: c.saludo || '',
      fijas: [], cierre: '', clave: '', claveFlags: '', claveTxt: '', tipo: c.tipo,
      montoEnTexto: d.pedir > 0 ? d.pedir : 0,
      cifrasExtra: [...cifrasPermitidas(d), ...telGrupos],
      maestro: {
        pedir: d.pedir, conCampana: d.conCampana, ahorro: d.ahorro, cuandoManana: d.cuandoManana,
        segundo: d.segundo, comprobante: !d.conCampana && d.situacion === 'no sé si ya pagó',
        visita: d.visita, notaDondeAndas: /\b(sector|zona|colonia|recorrido|ruta|cerca|por\s+(?:su|la)\s+(?:casa|zona|calle))\b/i.test(d.nota),
        extension: d.segundo ? 'corto' : d.extension, emojis: ({ M1: [2, 3], M2: [4, 5], M3: [6, 7] })[plan.partes.M] || [2, 7],
        anteriores,
      },
    },
  };
}
