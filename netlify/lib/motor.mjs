// ═══════════════════════════════════════════════════════════════════════
// v554 · EL MOTOR DEL COBRO (PLAN-MOTOR.md, paso 1)
// ═══════════════════════════════════════════════════════════════════════
//
// Angel, 4-dic: «no quiero que se tomen solo de ejemplos, quiero un prompt, un motor, un generador». 5-dic: «que
// detecte cuando puede ser el requerido o un abono, que detecte cuando es campaña y demás» y «Todo lo que necesitas
// saber y los enfoques que busco y quiero están en los mensajes que envié». 9-dic, con una campaña que escribió el
// prompt de la v531: «debería ser los mensajes como en mis conversaciones que analizaste, bien detallados, explicados
// las campañas, visuales y debía ser un prompt para diferentes mensajes. Pero solo es una plantilla».
//
// EL MOTOR EN UNA LÍNEA (PLAN-MOTOR §2): JS lee el caso y decide qué se pide (detectarCaso, §3); el modelo decide cómo
// negociarlo y lo escribe con UN prompt sin ejemplos (sistemaMotor, §4), en el orden y la forma de sus mensajes del
// 4-dic; el código revisa los hechos y la forma (vGestorMaestro con g.maestro.motor, en www/ia-guardrail.js, §6).
//
// Este archivo es puro: recibe números y textos ya leídos y no importa nada del servidor (prompt-maestro.mjs lo usa).
// Las cifras y los cortes salen de los mensajes de Angel del 4-dic y de lo que leyó el Bluebird ese día (§1 y §3):
//   · la campaña que queda abajo de su requerido va siempre; arriba, solo hasta una sexta parte de él (16% sí, 17% no);
//   · sin campaña: un solo pago atrasado = su pago; más de un pago (su requerido pasa de 1.5 veces su semanal; sin su
//     semanal, 8 días o más) = su pago, con la puerta del abono; un abono, con el chip, la nota o lo que dijo en su chat;
//   · lo menos que acepta la PAX en «Pago de otra cantidad»: el 20% de su requerido, hacia arriba, nunca menos de $50.
//
// INTERRUPTOR: MOTOR (CONVAU_MOTOR=apagado, en Firebase y en Netlify, sin APK) = la v531 y la v530 tal cual.

export const MOTOR = true && process.env.CONVAU_MOTOR !== 'apagado';

/** Los cortes del 4-dic (PLAN-MOTOR §3), en un solo lugar. */
export const CORTES = Object.freeze({
  sextaParte: 6,        // la campaña arriba del requerido va si lo de más × 6 ≤ su requerido
  puertaVeces2: 3,      // más de un pago: 2 × requerido > 3 × semanal (pasa de 1.5 veces)
  puertaDias: 8,        // sin su semanal: 8 días o más de atraso
  minimoPct: 20,        // lo menos que acepta la PAX: el 20% de su requerido…
  minimoPiso: 50,       // …y nunca menos de $50
  chatDias: 14,         // lo que dijo en su chat cuenta si es de los últimos 14 días
});

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** Como lo escribe la app: «$1,250». */
export const pesos = n => '$' + Math.round(Number(n)).toLocaleString('es-MX');
const entero = n => (Number(n) > 0 ? Math.round(Number(n)) : 0);
const sinAcentos = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86_400_000);
/** «el 2 de diciembre» (con el año si no es el de hoy). */
const fechaCorta = (iso, hoy = '') => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return `el ${d} de ${MESES[m - 1]}` + (hoy && String(y) !== String(hoy).slice(0, 4) ? ' de ' + y : '');
};
/** «viernes 12 de diciembre». */
const fechaConDia = iso => {
  const [y, m, d] = String(iso).split('-').map(Number);
  return `${DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} de ${MESES[m - 1]}`;
};

/** Lo menos que acepta la PAX en «Pago de otra cantidad»: el 20% de su requerido, hacia arriba, y nunca menos de $50. */
export function minimoPax(requerido) {
  const r = entero(requerido);
  // Con enteros: (r × 20 + 99) / 100 hacia abajo es el 20% hacia arriba, sin errores de coma flotante.
  return Math.max(CORTES.minimoPiso, Math.floor((r * CORTES.minimoPct + 99) / 100));
}

// ═════════════════════════════════════════════════════════════════
// LAS SEÑALES DEL ABONO (PLAN-MOTOR §3.2)
// ═════════════════════════════════════════════════════════════════
// La nota del gestor que dice que solo puede una parte. Sobre el texto sin acentos y en minúsculas. «Su abono» no
// cuenta (es su pago, en el habla de Angel: «pasar a recibirle su abono»); «un abono» o «algún abono», sí.
const NOTA_PARTE_RX = /\buna\s+parte\b|\blo\s+que\s+pueda\b|\bno\s+tiene\s+(?:el\s+)?(?:completo|todo|para\s+todo)\b|\bno\s+le\s+(?:alcanza|ajusta|completa)\b|\bsolo\s+(?:puede|tiene|trae|junto)\s+(?:dar|pagar|abonar|para|\$?\s?\d)|\b(?:un|algun)\s+abono\b|\babono\s+parcial\b|\bparcial(?:mente)?\b/;
// Lo que dijo él en su chat: que no tiene el completo…
const CHAT_SIN_COMPLETO_RX = /\bno\s+(?:tengo|traigo|junte|junto|reuni|complete|completo|alcance)\s+(?:el\s+|lo\s+)?(?:completo|todo|total)\b|\bno\s+me\s+(?:alcanza|ajusta|completa|alcanzo)\b|\b(?:solo|nada\s+mas|nomas|unicamente)\s+(?:tengo|traigo|junte|le\s+puedo|puedo|podria)\b/;
// …o una cantidad que ofrece (un verbo de dar o pagar cerca de la cifra).
const CHAT_OFRECE_RX = /\b(?:le\s+)?(?:puedo|podria|voy\s+a|iba\s+a|quiero|pienso)\s+(?:dar|pagar|abonar|depositar|mandar|dejar|juntar|entregar)\b|\ble\s+(?:doy|pago|abono|deposito|mando|dejo|entrego)\b|\b(?:doy|pago|abono|deposito|mando|dejo|entrego)\s+\$?\s?\d/;
/** Las cantidades de un texto (de 50 en adelante): sin horas («5:30»), fechas («15/12») ni teléfonos. */
export function cantidadesDe(texto) {
  const t = String(texto || '');
  const out = [];
  for (const m of t.matchAll(/(?<![\d:/.,])\$?\s?(\d{1,3}(?:,\d{3})+|\d{2,6})(?![\d:/]|[.,]\d)/g)) {
    const n = Number(m[1].replace(/,/g, ''));
    if (n >= CORTES.minimoPiso) out.push(n);
  }
  return out;
}

/** La nota que dice que solo puede una parte: { cantidad } (la cifra si trae una sola menor que su requerido) o null. */
export function notaDiceParte(nota, requerido = 0) {
  const k = sinAcentos(nota);
  if (!k || !NOTA_PARTE_RX.test(k)) return null;
  const r = entero(requerido);
  const cs = [...new Set(cantidadesDe(nota).filter(n => !r || n < r))];
  return { cantidad: cs.length === 1 ? cs[0] : 0 };
}

/**
 * Lo que dijo él en su chat en los últimos 14 días: que no tiene el completo u ofreció una cantidad menor que su
 * requerido. { cantidad (la cifra si dijo una sola), fecha (la del último que lo dijo), dijo: 'no tiene el completo' |
 * 'ofreció $…' } o null. Solo mensajes suyos de texto con fecha segura (sin fecha no se sabe si son recientes).
 */
export function chatDiceParte(conversacion, requerido = 0, hoyFecha = '') {
  const r = entero(requerido);
  const suyos = (Array.isArray(conversacion) ? conversacion : []).filter(m => m && m.cliente && !m.borrado
    && (m.tipo || 'texto') === 'texto' && m.texto && /^\d{4}-\d{2}-\d{2}$/.test(String(m.fecha || ''))
    && hoyFecha && diasEntre(m.fecha, hoyFecha) >= 0 && diasEntre(m.fecha, hoyFecha) <= CORTES.chatDias);
  let fecha = '', sinCompleto = false;
  const ofrecidas = [];
  for (const m of suyos) {
    const k = sinAcentos(m.texto);
    const sc = CHAT_SIN_COMPLETO_RX.test(k);
    const cs = CHAT_OFRECE_RX.test(k) || sc ? cantidadesDe(m.texto).filter(n => !r || n < r) : [];
    if (sc || cs.length) {
      if (sc) sinCompleto = true;
      ofrecidas.push(...cs);
      if (!fecha || m.fecha > fecha) fecha = m.fecha;
    }
  }
  if (!fecha) return null;
  const distintas = [...new Set(ofrecidas)];
  const cantidad = distintas.length === 1 ? distintas[0] : 0;
  return { cantidad, fecha, dijo: cantidad ? `ofreció ${pesos(cantidad)}` : sinCompleto ? 'dijo que no tiene el completo' : 'ofreció menos que su requerido' };
}

// ═════════════════════════════════════════════════════════════════
// DÓNDE VA CON ÉL (PLAN-MOTOR §3.3)
// ═════════════════════════════════════════════════════════════════
/**
 * El compromiso de pago que tiene pendiente y todavía no llega (de hoy en adelante), de los compromisos que manda el
 * teléfono ({ clave: compromiso }): el más próximo, { fecha, fechaTxt, monto, hoy } o null.
 */
export function compromisoPendiente(compromisos, clienteKey, hoyFecha) {
  if (!clienteKey || !hoyFecha || !compromisos || typeof compromisos !== 'object') return null;
  const lista = Object.values(compromisos)
    .filter(x => x && typeof x === 'object' && x.clienteKey === clienteKey && x.tipo === 'pago' && x.estado === 'pendiente'
      && /^\d{4}-\d{2}-\d{2}$/.test(String(x.fecha || '')) && String(x.fecha) >= hoyFecha)
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (!lista.length) return null;
  const x = lista[0];
  return { fecha: String(x.fecha), fechaTxt: fechaConDia(x.fecha), monto: entero(x.monto), hoy: String(x.fecha) === hoyFecha };
}

/** Tus mensajes seguidos sin respuesta al final de la conversación: { n, desde } o null (si contestó o no hay). */
export function seguidosSinRespuesta(conversacion, hoyFecha = '') {
  const conv = Array.isArray(conversacion) ? conversacion : [];
  let n = 0, desde = '';
  for (let i = conv.length - 1; i >= 0 && !conv[i].cliente; i--) {
    if (conv[i].borrado) continue;
    n++;
    if (conv[i].fecha) desde = conv[i].fecha;
  }
  if (!n || !conv.some(m => !m.cliente)) return null;
  const cuando = !desde ? '' : diasEntre(desde, hoyFecha) === 0 ? 'desde hoy' : diasEntre(desde, hoyFecha) === 1 ? 'desde ayer' : 'desde ' + fechaCorta(desde, hoyFecha);
  return { n, desde: cuando };
}

// ═════════════════════════════════════════════════════════════════
// EL DETECTOR (PLAN-MOTOR §3): el caso, lo que se pide y la línea gris
// ═════════════════════════════════════════════════════════════════
/**
 * @param o {
 *   requerido, sugerido (el de la PAX: su requerido más su semanal), campana ({ total, nombre } de la caja de la oferta
 *   o null), dias, solucion ('auto' | 'abono'), chipSugerido (la cifra del chip «Sugerido», 0 sin él), nota,
 *   conversacion, hoyFecha, compromiso (compromisoPendiente), sinCifras (sin cifras tuyas ni del banco), avisoSinCifras (la
 *   línea gris lo dice: «Incluir cifras» apagado en la ficha; en el número libre es no haber escrito el monto)
 * }
 * @returns { tipo: 'campana' | 'compromiso' | 'su-pago' | 'con-puerta' | 'abono' | 'sugerido', pide (0 = sin cifra),
 *   campana, descartada, puerta, abono, compromiso, semanal, porque (el «Por qué» de EL CASO), linea (la línea gris) }
 */
const CAMPANA_PORQUE = 'su cuenta tiene hoy una campaña de regularización autorizada en la PAX';
export function detectarCaso(o = {}) {
  const sinCifras = !!o.sinCifras;
  const R = sinCifras ? 0 : entero(o.requerido);
  const S = sinCifras ? 0 : entero(o.sugerido);
  const semanal = R > 0 && S > R ? S - R : 0;
  const dias = entero(o.dias);
  const notaChip = [];
  const fin = (x, linea) => ({ campana: null, descartada: null, puerta: null, abono: null, compromiso: null, semanal, ...x,
    linea: linea + notaChip.join('') + (sinCifras && o.avisoSinCifras ? ' · «Incluir cifras» apagado: sin cifras tuyas ni del banco' : '') });

  // 1 · Un compromiso que no ha llegado: el mensaje lo confirma (y no pide el pago para hoy si es otro día).
  const cmp = o.compromiso && o.compromiso.fecha ? { ...o.compromiso, monto: sinCifras ? 0 : entero(o.compromiso.monto) } : null;
  const T0 = o.campana && entero(o.campana.total);
  if (cmp) {
    const cuanto = cmp.monto ? ` (${pesos(cmp.monto)})` : '';
    return fin({ tipo: 'compromiso', pide: cmp.monto, compromiso: cmp,
      porque: cmp.hoy ? 'su compromiso de pago es hoy' : 'tiene un compromiso de pago que todavía no llega' },
      `Compromiso ${cmp.hoy ? 'de hoy' : 'del ' + cmp.fechaTxt}${cuanto}, pendiente: lo confirma${cmp.hoy ? '' : ' · no pide pago hoy'}`
      + (T0 ? ` · la campaña de ${pesos(T0)} no va: tiene compromiso` : ''));
  }

  // 2 · La campaña de la caja: abajo de su requerido, siempre; arriba, hasta una sexta parte de él.
  let descartada = null;
  if (T0 > 0) {
    const T = T0;
    const nombre = String((o.campana && o.campana.nombre) || '');
    if (o.solucion === 'abono') notaChip.push(' · el chip «Abono parcial» no aplica con campaña (es un solo pago)');
    else if (entero(o.chipSugerido) > 0 && !sinCifras) notaChip.push(' · con campaña no se pide el sugerido');
    const de = ' (de la caja de la oferta)';
    if (!R) {
      return fin({ tipo: 'campana', pide: T, campana: { total: T, nombre, diferencia: 0, signo: null, pct: 0 },
        porque: CAMPANA_PORQUE },
        `Campaña de ${pesos(T)}${de}: sin su requerido no se compara · pide ${pesos(T)}`);
    }
    if (T <= R) {
      const dif = R - T;
      return fin({ tipo: 'campana', pide: T, campana: { total: T, nombre, diferencia: dif, signo: dif ? 'menos' : 'igual', pct: Math.round(dif * 100 / R) },
        porque: CAMPANA_PORQUE },
        `Campaña de ${pesos(T)}${de}: ` + (dif ? `${pesos(dif)} menos que su requerido` : 'igual a su requerido') + ` · pide ${pesos(T)}`);
    }
    const exceso = T - R;
    // El % de la línea gris nunca contradice el corte (una sexta parte = 16.7%): hacia abajo si va (16% sí) y hacia
    // arriba si no va (17% no), como lo dice PLAN-MOTOR §3.
    const pct = Math.floor(exceso * 100 / R);
    if (exceso * CORTES.sextaParte <= R) {
      return fin({ tipo: 'campana', pide: T, campana: { total: T, nombre, diferencia: exceso, signo: 'mas', pct },
        porque: CAMPANA_PORQUE },
        `Campaña de ${pesos(T)}${de}: ${pesos(exceso)} más que su requerido (${pct}%) · pide ${pesos(T)}`);
    }
    descartada = { total: T, exceso, pct: Math.ceil(exceso * 100 / R) };
    notaChip.length = 0;
  }
  const antes = descartada ? `La campaña de ${pesos(descartada.total)} pasa de su requerido (${pesos(R)}) por ${descartada.pct}%: no va · ` : '';
  const conD = x => ({ ...x, descartada });

  // 3 · Sin campaña (§3.2): la primera fila que aplique.
  if (o.solucion === 'abono') {
    return fin(conD({ tipo: 'abono', pide: 0, abono: { fuente: 'chip', cantidad: 0, minimo: 0, ofrecio: 0, fecha: '' },
      porque: 'el gestor pidió un abono (el chip «Abono parcial»)' }),
      antes + 'Un abono: lo pediste con «Abono parcial» · sin cifra (le pregunta con cuánto empieza)');
  }
  const chipS = sinCifras ? 0 : entero(o.chipSugerido);
  if (chipS > 0) {
    return fin(conD({ tipo: 'sugerido', pide: chipS, porque: 'el gestor escogió su pago sugerido' }),
      antes + `Su sugerido: lo escogiste tú · pide ${pesos(chipS)}`);
  }
  const abonoCon = (fuente, cantidad0, fecha, porque, lineaPorque) => {
    const minimo = minimoPax(R);
    const cantidad = sinCifras ? 0 : entero(cantidad0);
    const bajo = cantidad > 0 && cantidad < minimo;
    const pide = cantidad > 0 ? Math.max(cantidad, minimo) : 0;
    return fin(conD({ tipo: 'abono', pide, abono: { fuente, cantidad: pide, minimo: bajo ? minimo : 0, ofrecio: cantidad, fecha },
      porque: porque + (bajo ? `; lo menos que puedes registrar es ${pesos(minimo)}` : '') }),
      antes + 'Un abono: ' + lineaPorque + (pide ? ` · pide ${pesos(pide)}` : ' · sin cifra (le pregunta con cuánto empieza)')
      + (bajo ? ` · lo menos que acepta la PAX: ${pesos(minimo)} (calculado)` : ''));
  };
  const nota = notaDiceParte(o.nota, R);
  if (nota) return abonoCon('nota', nota.cantidad, '', 'la nota del gestor dice que solo puede una parte', 'tu nota dice que solo puede una parte');
  const chat = chatDiceParte(o.conversacion, R, o.hoyFecha);
  if (chat) return abonoCon('chat', chat.cantidad, chat.fecha, `en su chat (${fechaCorta(chat.fecha, o.hoyFecha)}) ${chat.dijo}`, `en su chat ${fechaCorta(chat.fecha, o.hoyFecha)} ${chat.dijo}`);

  // Más de un pago: su requerido pasa de 1.5 veces su semanal; sin su semanal, 8 días o más de atraso.
  const masDeUno = semanal > 0 ? 2 * R > CORTES.puertaVeces2 * semanal : dias >= CORTES.puertaDias;
  // Cuántos pagos debe, con un decimal que no contradice el corte: hacia arriba con la puerta (pasa de 1.5) y hacia
  // abajo sin ella (1.5 o menos).
  const veces = semanal > 0 ? (masDeUno ? Math.ceil(R * 10 / semanal) : Math.floor(R * 10 / semanal)) / 10 : 0;
  const debe = `debe ${veces} pago${veces === 1 ? '' : 's'}`;
  const pideTxt = R ? ` · pide ${pesos(R)}` : ' · pide su pago (sin cifra)';
  if (masDeUno) {
    return fin(conD({ tipo: 'con-puerta', pide: R, puerta: { veces, porDias: !semanal },
      porque: 'debe más de un pago' }),
      antes + 'Su pago, con puerta: ' + (semanal ? debe : `${dias} días de atraso, sin su semanal`) + pideTxt);
  }
  return fin(conD({ tipo: 'su-pago', pide: R, porque: 'debe un solo pago' }),
    antes + 'Su pago: ' + (semanal ? debe : dias ? `${dias} día${dias === 1 ? '' : 's'} de atraso, sin su semanal` : 'sin su semanal ni días de atraso') + pideTxt);
}

// ═════════════════════════════════════════════════════════════════
// EL PROMPT (PLAN-MOTOR §4 y §5): uno solo, sin ejemplos ni frases para copiar
// ═════════════════════════════════════════════════════════════════
// Lo que hacen los mensajes de Angel del 4-dic, como reglas y hechos: el saludo con su nombre y 👋, quién eres y por qué
// le escribes; lo que pides solo en su línea, en negritas, con 💰; con campaña, la diferencia con su requerido, lo que
// consigue con ✅ y por qué le conviene con 📌 o 🎯; cómo se aplica y la visita con 🏠; tu recomendación; y la pregunta de
// su decisión con su nombre y 🤝. LOS HECHOS van solo los del caso (con los de dos casos juntos, el modelo los mezclaba:
// v531). Lo que la revisión caza no se escribe aquí, ni para prohibirlo (la lección de la v384: escribirlo sube su
// probabilidad); se dice lo que sí va.

/** Lo que busca el mensaje, por caso. */
const BUSCAS = {
  campana: 'que aproveche la campaña de regularización que tiene autorizada su cuenta',
  'su-pago': 'que haga su pago',
  sugerido: 'que haga su pago sugerido',
  'con-puerta': 'que haga su pago completo o, si hoy no puede, que te proponga un abono para revisarlo',
  abono: 'que dé un abono',
  compromiso: 'que te confirme que su compromiso de pago sigue en pie',
};

/** LOS HECHOS de cada caso (solo los suyos). */
function hechosDelCaso(caso, d) {
  const t = caso.tipo;
  if (t === 'campana') {
    return [
      '- La campaña está autorizada hoy en la PAX para su cuenta. Lo que paga con ella es el MONTO A PEDIR, en un solo pago, sin parcialidades.',
      caso.campana && caso.campana.signo
        ? '- La DIFERENCIA con su pago requerido viene calculada en los DATOS: dila tal cual, con su cifra (cuánto menos paga, o cuánto adicional).'
        : '- Sin su pago requerido en los DATOS no hay diferencia que decir: la propuesta se sostiene con lo que consigue.',
      '- Lo que consigue: su cuenta queda al corriente y su siguiente pago semanal queda cubierto por adelantado. No hay otro descuento, plan ni beneficio.',
      '- Cómo se aplica: tú seleccionas la campaña y registras su pago desde tu dispositivo de cobranza. Por eso el pago con la campaña lo recibes tú, en persona.',
      '- La campaña es un hecho de hoy: sin condiciones, plazos ni fechas. No expliques por qué cuesta lo que cuesta ni de qué se compone lo que debe: lo que le conviene se ve en la diferencia y en lo que consigue.',
      '- No le pidas comprobante ni le sugieras que quizá ya pagó: con un pago normal la campaña ya no se aplica.',
    ];
  }
  if (t === 'compromiso') {
    return [
      '- Quedó de pagar lo que dice SU COMPROMISO en los DATOS (lo registró el gestor). Tu mensaje se lo confirma: le recuerdas lo que quedó y le preguntas si sigue en pie.',
      caso.compromiso && caso.compromiso.hoy ? '- Su compromiso es hoy: se lo confirmas para hoy.'
        : '- Todavía no llega su fecha: no le pides el pago para hoy ni le adelantas la fecha.',
      '- Solo lo que quedó: no le propones otra cosa.',
    ];
  }
  if (t === 'abono') {
    const a = caso.abono || {};
    return [
      caso.pide > 0 ? '- Lo que pides es un abono: el MONTO A PEDIR, para el CUÁNDO.'
        : '- Lo que pides es un abono para el CUÁNDO, sin cifra: que te diga con cuánto puede comenzar.',
      d.requerido > 0 ? '- Su pago requerido va como dato: la meta sigue siendo que se ponga al corriente.' : '',
      '- Un abono no es un arreglo aprobado: no le prometas cuándo ni cómo se cubre lo demás; eso se revisa cuando conteste.',
      a.minimo > 0 ? '- Lo que te ofreció es menos de lo que puedes registrar: le pides por lo menos LO MENOS QUE PUEDES REGISTRAR, como dato.' : '',
    ].filter(Boolean);
  }
  if (t === 'sugerido') {
    return ['- Lo que pides es su pago sugerido (lo escogió el gestor), para el CUÁNDO: con él su cuenta queda al corriente y su siguiente pago semanal queda cubierto.'];
  }
  // v554 · Sin frase que copiar: con «no necesita tomarlo como referencia» (las palabras de Angel en 1 de sus 3 mensajes
  // sin campaña), el modelo la ponía en casi todos (la ronda real del 9-dic). Nombrarlo es opcional.
  const sug = d.normal > d.requerido && d.requerido > 0
    ? '- Su pago sugerido no se pide ni se ofrece, y no hace falta nombrarlo. Si lo nombras, es solo para que sepa que no lo necesita.' : '';
  if (t === 'con-puerta') {
    return [
      '- Debe más de un pago (para tu razonamiento: no le dices cuántos debe ni cuánto tiempo lleva). Lo que pides es su pago requerido, para el CUÁNDO: es lo que realmente necesita cubrir para ponerse al corriente.',
      sug,
      '- La puerta: si hoy no puede el completo, le dejas abierto que te proponga una cantidad, para revisarla. No es una oferta ni un arreglo aprobado: no le prometas nada que no esté autorizado.',
    ].filter(Boolean);
  }
  return [
    '- Debe un solo pago (para tu razonamiento). Lo que pides es su pago requerido, para el CUÁNDO: con él su cuenta queda al corriente y no se le acumula con el siguiente.',
    sug,
  ].filter(Boolean);
}

/** CÓMO LO ESCRIBES, en el orden de los mensajes de Angel (§4.5). */
function comoLoEscribes(caso, d) {
  const t = caso.tipo;
  const conCifra = caso.pide > 0;
  // v554 · Sin campaña la razón no se le da escrita: con «quieres ayudarle a resolver su cuenta con lo que realmente
  // necesita cubrir», el modelo la copiaba tal cual en 11 de 16 mensajes (la ronda real del 9-dic).
  const porQueEscribe = t === 'campana' ? ': encontraste una campaña para su cuenta'
    : t === 'compromiso' ? ': por el compromiso de pago que tiene contigo'
    : ', con tus palabras y desde su caso (EL CASO y su CONTEXTO): cada mensaje la dice distinto';
  const tres = {
    campana: '3. La diferencia con su pago requerido; lo que consigue, con ✅ al principio de cada renglón (un renglón por cosa); y por qué le conviene a él, en una oración que empiece con 📌 o 🎯.',
    'su-pago': '3. Por qué le conviene cubrirlo en el CUÁNDO, dicho para su caso, en una oración que empiece con 📌.',
    sugerido: '3. Lo que consigue con su pago sugerido, con ✅ al principio de cada renglón; y por qué le conviene, en una oración que empiece con 📌.',
    'con-puerta': '3. Por qué es lo que necesita cubrir, dicho para su caso; y la puerta, en una oración que empiece con 📌.',
    abono: '3. Su pago requerido como dato y por qué el abono le sirve en el CUÁNDO, dicho para su caso, en una oración que empiece con 📌.',
    compromiso: '3. Lo que quedó (la fecha y, si viene, el monto de su compromiso), en una oración que empiece con 📌.',
  }[t];
  const cuatro = t === 'compromiso'
    ? (d.visita ? '4. Si le sirve, tu visita: puedes acudir a su domicilio a recibirlo ese día, en una línea que empiece con 🏠.' : '4. Sin visita ni domicilio: la NOTA dice que no quiere que pases.')
    : '4. Cómo se aplica: tú ' + (t === 'campana' ? 'seleccionas la campaña y registras' : 'registras') + ' su pago desde tu dispositivo de cobranza'
      + (d.visita ? '. Y tu visita: puedes acudir a su domicilio a recibirlo, en una línea que empiece con 🏠.' : '. Sin visita ni domicilio: la NOTA dice que no quiere que pases.');
  const L = [
    'CÓMO LO ESCRIBES (en este orden: es el de los mensajes del gestor)',
    d.segundo
      ? '1. Es el segundo mensaje de hoy: un saludo breve con su nombre, sin volver a presentarte, y retomas la propuesta.'
      : `1. El SALUDO de los DATOS con su nombre y 👋 al final, en su propia línea. Luego quién eres y por qué le escribes hoy, en una oración${porQueEscribe}.`,
    // (Sin «Lo que pides» al principio del paso: el modelo lo copió una vez como texto, de tú, en la ronda real del 9-dic.)
    conCifra
      ? '2. Una línea para la cifra: ' + (t === 'campana' ? '💰 o 🔥' : '💰') + ' al principio y la cifra en negritas (un asterisco de cada lado); si lleva palabras, pocas.'
      : '2. Lo que le pides, en una oración corta y clara que empiece con 💰.',
    tres,
    cuatro,
    // (Sin frases que copiar: «lo que tú harías en su lugar» y «la pregunta de su decisión» salían tal cual.)
    '5. Tu recomendación para él, si la tienes, en una oración.',
    '6. Al final, una sola pregunta sobre lo que pides, que pueda contestar ya, con su nombre y 🤝 al final de la línea. No le preguntes la hora ni el día: eso se acuerda cuando conteste. Que no se parezca a la de FRASES YA USADAS ni a la de TU MENSAJE ANTERIOR.',
    '',
    'Las palabras son tuyas y cambian con cada cliente: la entrada, la razón, si la diferencia o lo que consigue va en una lista o en una oración, qué va en MAYÚSCULAS y qué en negritas. Lo que no cambia es el orden. Cada parte una vez: más desarrollo, no relleno.',
  ];
  // (Sin nombrar lo que no hay: la lección de la v384, escribirlo sube su probabilidad.)
  if (t !== 'campana') L.push('No es un anuncio: sin exclamaciones ni palabras de promoción. Es una propuesta seria entre dos personas.');
  return L;
}

/** LOS CHIPS (§4.6). */
function losChips(caso, d) {
  const sinCampana = caso.tipo !== 'campana' && caso.tipo !== 'compromiso';
  return [
    'LOS CHIPS',
    '- SITUACIÓN: primer mensaje = te presentas y le propones; «no sé si ya pagó» = igual que el primer mensaje'
      + (sinCampana ? ', más una oración: si ya realizó su pago, que te mande su comprobante' : '')
      + '; segundo mensaje de hoy = corto, sin presentarte, retoma la propuesta' + (caso.pide > 0 ? ' con su cifra.' : '.'),
    '- CUÁNDO: ' + (d.cuandoManana ? 'es mañana: hoy queda dicho, y el pago y la visita son mañana.' : 'el pago es hoy.'),
    '- PRESIÓN: suave = cordial y cercano, sin dejar de proponer; media = directo y seguro, con calidez; alta = firme: que quede claro que es importante resolverlo en el CUÁNDO, sin amenazar.',
    '- EXTENSIÓN: detallado = unos 900 caracteres, con todas las partes desarrolladas; normal = las mismas partes, más cortas (unos 600 caracteres); corto = lo que pides, lo que consigue y la pregunta (unos 350 caracteres).',
    ...(d.lineas > 0 ? ['- LÍNEAS: el mensaje lleva justo las líneas de texto que dicen los DATOS (sin contar las líneas en blanco). Mandan sobre la Extensión.'] : []),
    '- VISITA: «sí» = le ofreces acudir a su domicilio a recibirlo, sin pedirle hora; «no» = ni visita ni domicilio.',
  ];
}

const FORMA_MOTOR = [
  'LA FORMA (WhatsApp, en el celular)',
  '- Renglones cortos y párrafos breves separados por una línea en blanco: que se lea de un vistazo.',
  '- Negritas con un asterisco de cada lado (*así*): lo que pides siempre; lo demás, poco.',
  '- Los emojis van donde dice CÓMO LO ESCRIBES, al principio de su línea (👋 y 🤝 al final de la suya), y ningún otro.',
  '- Hasta 1,200 caracteres. Lo que pides y su cifra van arriba, en los primeros renglones.',
  '- Sin títulos, sin firma, sin etiquetas ni código.',
];

const CONVERSACION_MOTOR = [
  'LA CONVERSACIÓN',
  'La CONVERSACIÓN es lo que de verdad se dijeron por WhatsApp, y DÓNDE VA CON ÉL dice si contestó y cuándo. Parte de eso: si dijo algo, respóndele a eso. No le copies sus palabras de regreso ni le digas que revisaste su chat. Un mensaje con «fecha no segura» no dice cuándo fue. Si lo último se habló hace más de una semana, no es reciente: nada de «hace unos días».',
];

/**
 * El prompt del motor para este mensaje. `d` es lo que calculó datosMaestro con el motor: `caso` (detectarCaso),
 * requerido, normal (su sugerido de la PAX), visita, segundo, cuandoManana, lineas y conversacion.
 */
export function sistemaMotor(d, gestor = '') {
  const caso = d.caso;
  const quien = gestor ? `${gestor}, gestor de cobranza de Banco Azteca` : 'gestor de cobranza de Banco Azteca';
  const buscas = BUSCAS[caso.tipo] + (caso.tipo === 'abono' && !(caso.pide > 0) ? ' y te diga con cuánto puede comenzar' : '');
  const L = [
    `Eres ${gestor ? quien : 'el ' + quien}. Le escribes por WhatsApp, desde tu teléfono, a un cliente con su crédito atrasado. Negocias como un gestor con experiencia: seguro, claro y cercano, siempre de usted y en español de México. Tu mensaje busca una decisión: ${buscas}.`,
    '',
    'LOS HECHOS (el código los revisa; no se negocian)',
    '- Cada cifra sale de los DATOS y se escribe igual, con $ y comas. No calcules, no redondees y no agregues ninguna: lo que no está en los DATOS no existe.',
    ...hechosDelCaso(caso, d),
    '- Él realiza el pago; tú lo recibes y lo registras.' + (d.visita ? ' Tu visita se la ofreces: no está acordada.' : ''),
    `- Te presentas como ${quien}, aunque ya hayan hablado otro día (en el segundo mensaje de hoy, ya no).`,
    '- Nada de cuánto tiempo o cuántos pagos lleva atrasado, de qué se compone lo que debe, su salud o su ánimo, su familia o sus referencias, ni por dónde andas tú (salvo que la NOTA lo diga). Nada de amenazas, consecuencias ni urgencias inventadas.',
    '',
    'EL CASO',
    'EL CASO de los datos lo decidió el código con lo que se sabe de su cuenta: qué pides, por qué y dónde va la conversación con él. No pidas otra cosa ni otra cifra.',
    '',
    'PIENSA ANTES DE ESCRIBIR',
    'Escribe primero una línea que empiece con «ESTRATEGIA:» (el cliente no la ve: el código la quita antes de enviar), breve y sin repetir las cifras, con sus partes separadas por « | »:',
    'cliente: lo que sabes de él que importa para esta propuesta (lo que dijo, si contesta, cómo ha pagado) | objeción: lo que él dijo o lo que su caso respalda que lo detendría, y cómo se lo respondes; si nada lo respalda, «ninguna conocida» | razón: por qué a él le conviene decir que sí, dicho para su caso | respuesta: qué decisión le pides.',
    'Con EXTENSIÓN detallado, en la misma línea, una parte más: párrafos: lo que hará cada párrafo, con lo concreto que lleva (1) … / 2) … / 3) …).',
    'Luego escribe el mensaje que desarrolla esa estrategia.',
    '',
    ...comoLoEscribes(caso, d),
    '',
    ...losChips(caso, d),
    '',
    ...FORMA_MOTOR,
    '',
    ...(Array.isArray(d.conversacion) && d.conversacion.length ? [...CONVERSACION_MOTOR, ''] : []),
    'LO YA USADO',
    'FRASES YA USADAS, ESTRATEGIAS QUE YA USASTE y TU MENSAJE ANTERIOR son para que no suenes igual: no copies sus frases, su entrada, su razón ni su cierre. No cambies de estrategia solo por variar: escoge la que le sirve a este cliente.',
    '',
    'LA NOTA DEL GESTOR',
    'Manda sobre todo lo demás, menos LOS HECHOS.',
    '',
    'LO QUE ENTREGAS',
    'La línea ESTRATEGIA, una línea en blanco y el mensaje listo para WhatsApp: sin comillas ni explicaciones.',
  ];
  return L.join('\n');
}

/** El MONTO A PEDIR, como lo lee el modelo. */
function montoAPedir(caso) {
  if (caso.pide > 0) return pesos(caso.pide);
  if (caso.tipo === 'compromiso') return '(ninguno hoy: confirmas su compromiso)';
  if (caso.tipo === 'abono') return '(un abono, sin cifra: que te diga con cuánto puede comenzar)';
  return '(sin cifra: pide su pago sin decir el monto)';
}

/** «Qué pides» de EL CASO. */
function quePides(caso, d) {
  const cuando = d.cuandoManana ? 'mañana' : 'hoy';
  const R = d.requerido > 0 ? d.requerido : 0;
  switch (caso.tipo) {
    case 'campana': return `que aproveche la campaña: ${pesos(caso.pide)} en un solo pago`;
    case 'compromiso': {
      const c = caso.compromiso;
      return `que te confirme su compromiso (${c.hoy ? 'hoy' : 'el ' + c.fechaTxt}${c.monto ? ', ' + pesos(c.monto) : ''})` + (c.hoy ? '' : '; hoy no le pides el pago');
    }
    case 'abono': return caso.pide > 0 ? `un abono de ${pesos(caso.pide)} para ${cuando}` : `un abono para ${cuando}: que te diga con cuánto puede comenzar`;
    case 'sugerido': return `su pago sugerido (${pesos(caso.pide)}) para ${cuando}`;
    case 'con-puerta': return (R ? `su pago requerido (${pesos(R)})` : 'su pago') + ` para ${cuando}, con la puerta del abono si no puede completo`;
    default: return (R ? `su pago requerido (${pesos(R)})` : 'su pago (sin cifra)') + ` para ${cuando}`;
  }
}

/** El bloque DATOS del motor: solo los hechos del caso, ya calculados. */
export function bloqueDatosMotor(d) {
  const caso = d.caso;
  const t = caso.tipo;
  const L = ['DATOS'];
  L.push('Cliente: ' + (d.cliente || '(sin nombre seguro: salúdelo sin nombre)'));
  L.push('Saludo: ' + d.saludo);
  const comprobante = d.situacion === 'no sé si ya pagó' && t !== 'campana' && t !== 'compromiso';
  L.push('Situación: ' + d.situacion + (comprobante ? ' (va una oración: si ya realizó su pago, que te mande su comprobante)' : ''));
  L.push('Cuándo: ' + d.cuando);
  const R = d.requerido > 0 ? d.requerido : 0;
  if (t === 'campana') {
    const c = caso.campana;
    L.push('Campaña: ' + (c.nombre || 'de regularización') + ', autorizada hoy en la PAX para su cuenta');
    L.push('Lo que paga con la campaña, en un solo pago: ' + pesos(c.total));
    if (R) L.push('Su pago requerido: ' + pesos(R));
    if (c.signo === 'menos') L.push(`Diferencia: ${pesos(c.diferencia)} menos que su pago requerido`);
    else if (c.signo === 'mas') L.push(`Diferencia: ${pesos(c.diferencia)} adicionales a su pago requerido`);
    else if (c.signo === 'igual') L.push('Diferencia: lo mismo que su pago requerido');
    L.push('Lo que consigue: su cuenta queda al corriente y su siguiente pago semanal queda cubierto por adelantado');
    L.push('Cómo se aplica: tú seleccionas la campaña y registras su pago desde tu dispositivo de cobranza');
  } else if (t === 'compromiso') {
    const c = caso.compromiso;
    L.push(`Su compromiso: quedó de pagar ${c.hoy ? 'hoy' : 'el ' + c.fechaTxt}${c.monto ? ' ' + pesos(c.monto) : ''} (lo registró el gestor)`);
  } else if (t === 'abono') {
    const a = caso.abono || {};
    if (R) L.push('Su pago requerido (como dato: la meta sigue siendo ponerse al corriente): ' + pesos(R));
    if (a.fuente === 'chat' && a.ofrecio > 0) L.push(`Lo que te ofreció en su chat: ${pesos(a.ofrecio)}`);
    if (a.fuente === 'nota' && a.ofrecio > 0) L.push(`Lo que puede dar, según la nota: ${pesos(a.ofrecio)}`);
    if (a.minimo > 0) L.push(`Lo menos que puedes registrar: ${pesos(a.minimo)} (lo que ofreció es menos: pídele por lo menos eso, como dato)`);
  } else if (t === 'sugerido') {
    L.push('Su pago sugerido (lo escogió el gestor): ' + pesos(caso.pide));
    if (d.semanal > 0) L.push('Con él: su cuenta queda al corriente y su siguiente pago semanal (' + pesos(d.semanal) + ') queda cubierto');
    if (R) L.push('Su pago requerido (dato): ' + pesos(R));
  } else {
    if (R) L.push('Su pago requerido (con él queda al corriente): ' + pesos(R));
    if (R && d.normal > R) L.push('Su pago sugerido: ' + pesos(d.normal) + ' (no se lo pides ni se lo ofreces)');
  }
  L.push('Monto a pedir: ' + montoAPedir(caso));
  L.push('Visita: ' + (d.visita ? 'sí: puedes ofrecerle acudir a su domicilio a recibirlo (no está acordada)' : 'no: la nota dice que no quiere que pases; ni visita ni domicilio'));
  if (d.telefono) L.push('Teléfono para que te marque (inclúyelo tal cual): ' + d.telefono);
  L.push(`Presión: ${d.presion} · Extensión: ${d.segundo ? 'corto' : d.extension}`);
  if (d.lineas > 0) L.push(`Líneas: ${d.lineas} (líneas de texto, sin contar las líneas en blanco)`);
  L.push('Nota del gestor: ' + (d.nota ? '(abajo; va en este mensaje: si dice cuándo le pagan, a qué hora puede o qué dijo, tómalo en cuenta)' : '(sin nota)'));
  if (Array.isArray(d.conversacion) && d.conversacion.length) L.push(`Conversación: los últimos ${d.conversacion.length} mensajes de su chat (abajo, CONVERSACIÓN)`);
  L.push('', 'EL CASO (lo decidió el código: no pidas otra cosa)');
  L.push('Qué pides: ' + quePides(caso, d));
  L.push('Por qué: ' + caso.porque);
  L.push('Dónde va con él: ' + (d.dondeVa || 'primer contacto'));
  const ctx = [...((d.contexto && d.contexto.lineas) || [])];
  if (d.acuerdo && d.acuerdo.fechaTxt) ctx.push(`Un compromiso anterior que no se cumplió: quedó de pagar el ${d.acuerdo.fechaTxt}${d.acuerdo.montoTxt ? ' ' + d.acuerdo.montoTxt : ''} (sin reproche; solo si sostiene tu estrategia)`);
  L.push('', 'CONTEXTO DEL CLIENTE (para tu estrategia: usa solo lo que la sostenga; lo demás no se menciona)');
  L.push(...(ctx.length ? ctx : ['(nada guardado de él)']));
  return L.join('\n');
}

/** Las cifras que puede llevar el mensaje del motor (la revisión tumba cualquier otra). */
export function cifrasMotor(d) {
  const caso = d.caso;
  const a = caso.abono || {};
  const lista = [caso.pide, caso.tipo !== 'compromiso' ? d.requerido : 0,
    caso.campana ? caso.campana.total : 0, caso.campana ? caso.campana.diferencia : 0,
    caso.tipo === 'sugerido' ? d.semanal : 0,
    (caso.tipo === 'su-pago' || caso.tipo === 'con-puerta') && d.normal > d.requerido ? d.normal : 0,
    a.ofrecio, a.minimo, caso.compromiso ? caso.compromiso.monto : 0,
    d.acuerdo && d.acuerdo.montoTxt ? Number(String(d.acuerdo.montoTxt).replace(/\D/g, '')) : 0,
    ...((d.contexto && d.contexto.cifras) || [])];
  return [...new Set(lista.map(n => Math.round(Number(n) || 0)).filter(n => n > 0).map(String))];
}

/** Las cifras que el mensaje no pide (la revisión marca una pregunta que pida otra). */
export function otrasMotor(d) {
  const caso = d.caso;
  const a = caso.abono || {};
  const lista = [d.requerido, d.normal, caso.campana ? caso.campana.total : 0, a.minimo > 0 ? a.ofrecio : 0];
  return [...new Set(lista.map(n => Math.round(Number(n) || 0)).filter(n => n > 0 && n !== caso.pide))];
}
