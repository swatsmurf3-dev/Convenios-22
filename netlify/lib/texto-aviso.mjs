// netlify/lib/texto-aviso.mjs
//
// ─────────────────────────────────────────────────────────────────
// QUÉ ES ESTO
// ─────────────────────────────────────────────────────────────────
// Convierte los pendientes del día en el texto que llega por WhatsApp.
//
// ─────────────────────────────────────────────────────────────────
// POR QUÉ LLEVA NOMBRE, NÚMERO DE CLIENTE, TELÉFONO Y LA PROMESA
// ─────────────────────────────────────────────────────────────────
// Porque un aviso que dice "3 pendientes" no sirve para trabajar. El
// gestor lo lee en la calle, muchas veces sin abrir la app, y necesita
// saber a quién, con qué número buscarlo en la PAX, a qué teléfono
// llamarle y qué fue exactamente lo que prometió.
//
// La primera versión mandaba solo el conteo, por prudencia con el dato
// personal. Era prudencia mal puesta: le quitaba al aviso justo lo que
// lo hacía útil, sin ser la protección que parecía. Los mismos datos ya
// viajan a Firebase (Google), a Gemini para redactar los mensajes, y a
// Meta cada vez que se manda un WhatsApp a un cliente.
//
// LO QUE SÍ ES DISTINTO CON CALLMEBOT, y conviene tener presente: es un
// proyecto de una sola persona, sin contrato ni acuerdo de tratamiento
// de datos, con términos que le permiten almacenar y transmitir el
// contenido y que no lo responsabilizan de nada. El texto viaja como
// parámetro de URL, y los query strings quedan en logs de servidor por
// omisión. Firebase y Gemini también son terceros, pero con contrato
// detrás.
//
// Si eso deja de ser aceptable, el arreglo NO es recortar el aviso: es
// cambiar el último tramo por Telegram (bot propio, el texto va en el
// cuerpo de un POST y no en la URL) o por FCM. La lógica de este
// archivo no cambia — solo cambia quién entrega.
//
// ─────────────────────────────────────────────────────────────────
// TOPE DE LARGO
// ─────────────────────────────────────────────────────────────────
// El aviso viaja en una URL, y una URL demasiado larga la rechaza el
// servidor —normalmente sin decir por qué. Con un día cargado eso
// significaría no recibir NADA, que es el peor fallo posible para un
// aviso. Por eso se detalla hasta MAX_DETALLE y el resto se resume: es
// preferible un aviso incompleto a ninguno.

// Largo máximo de la URL completa ya codificada. Apache admite bastante
// más, pero 2048 es el tope clásico de muchos intermediarios y no hay
// forma de saber por dónde pasa la petición. Se deja margen para el
// host, el teléfono y la apikey.
const MAX_URL = 1800;

// Tope duro de bloques, además del de largo. Un aviso con veinte
// clientes no se lee en la calle aunque quepa.
const MAX_DETALLE = 10;

/** Lo que ocuparía este texto dentro de la URL final. */
function _largoUrl(texto) {
  return 90 + encodeURIComponent(texto).length;
}

/**
 * Neutraliza el texto que escribe una persona antes de meterlo en el
 * mensaje.
 *
 * POR QUÉ EXISTE: WhatsApp interpreta * _ ~ y ` como marcas de formato.
 * Una nota tuya que diga "pago_final del mes *urgente*" no se vería tal
 * cual: se comería los símbolos y pondría en cursiva y negrita trozos
 * al azar. Y peor, si los símbolos quedan desparejados, el formato se
 * derrama sobre TODO lo que sigue — los demás clientes del aviso
 * incluidos.
 *
 * También se aplastan los saltos de línea: una nota de tres renglones
 * rompería la estructura de bloques y el mensaje dejaría de leerse.
 *
 * Es la misma disciplina que el escapado de HTML en compromisos.js. El
 * texto que escribe una persona nunca entra crudo en algo que se
 * interpreta.
 */
function _limpio(t) {
  return String(t == null ? '' : t)
    .replace(/[*_~`]/g, '')
    // $ o \ seguidos de un dígito los interpreta el servidor de
    // CallMeBot como referencias a grupos de captura y los borra. Una
    // nota que diga "le debe $500" llegaría como "le debe 00". Se
    // separan con un espacio, que ya no forma esa referencia y deja el
    // texto legible.
    .replace(/([$\\])(\d)/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Las notas son texto libre y pueden salir largas. Sin tope, una sola
 *  nota de media página desplazaría a los demás clientes del aviso. */
function _nota(t, max = 120) {
  const s = _limpio(t);
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}

/**
 * El monto SIN el signo de pesos, y lleva su motivo.
 *
 * CallMeBot pasa el texto por lo que casi seguro es un preg_replace de
 * PHP, donde "$2" significa "grupo de captura 2". Al no existir ese
 * grupo lo sustituye por nada, así que "$2,500" llegó al teléfono como
 * ",500" — y "$500" habría llegado como "00", que es peor porque
 * parece una cifra válida.
 *
 * Se escribe "2,500 pesos" en vez de intentar escapar el signo: no
 * tenemos forma de comprobar desde aquí qué escapado entiende su
 * servidor, y una cifra de dinero mal escrita en un aviso de cobranza
 * no es un detalle cosmético. Certeza por encima de tipografía.
 *
 * Ojo: esto vale SOLO para el aviso de WhatsApp. En la app y en la
 * notificación del teléfono el signo se sigue usando normal, porque
 * ahí no hay ningún PHP de por medio.
 */
const money = (n) =>
  (n == null || !isFinite(Number(n))) ? '' : Number(n).toLocaleString('es-MX') + ' pesos';

/** Teléfono legible: 8341600611 → 834 160 0611. En la calle se marca a
 *  mano tanto como se toca, y agrupado se lee sin contar dígitos. */
function _tel(t) {
  const d = String(t || '').replace(/\D/g, '');
  if (d.length === 10) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
  return d;
}

/** 'YYYY-MM-DD' → 'Jueves 13 ago'. Solo se usa para los que se pasaron:
 *  en esos importa CUÁNDO se comprometió, no que sea "antes de hoy". */
function _fecha(f) {
  const [a, m, d] = String(f || '').split('-').map(Number);
  if (!a || !m || !d) return '';
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${DIAS[new Date(a, m - 1, d).getDay()]} ${d} ${MESES[m - 1]}`;
}

/**
 * El bloque de un pendiente.
 *
 * REGLA DE FORMATO, y es una sola para que se pueda seguir sin pensar:
 * las ETIQUETAS van en texto normal y los DATOS en *negrita*. Así lo
 * que resalta es siempre lo que hay que leer o teclear —el nombre, el
 * número de cliente, el teléfono, el monto— y no la palabra que lo
 * describe. Poner todo en negrita es lo mismo que no poner ninguna.
 *
 * En _cursiva_ va lo secundario: el día de pago y las notas de
 * contexto. Está ahí porque sirve, pero no compite con lo accionable.
 *
 * EMOJI POR TIPO, al principio del renglón del nombre:
 *   💵  compromiso de pago
 *   📝  nota con fecha
 *   ⚠️  se pasó de fecha (renglón propio, debajo del nombre)
 *
 * El de atraso va en renglón aparte y no pegado al nombre porque es lo
 * que decide si te importa el resto del bloque: tiene que verse antes
 * que los datos, no perdido entre ellos.
 */
function _bloque(c, hoy) {
  const lineas = [];
  const tarde = String(c.fecha || '') < hoy;
  const esPago = c.tipo === 'pago';

  lineas.push(`${esPago ? '💵' : '📝'} *${_limpio(c.nombre) || 'Cliente'}*`);

  if (tarde) lineas.push(`⚠️ *Se pasó* — era el ${_fecha(c.fecha)}`);

  if (c.numCliente) lineas.push(`Cliente *${_limpio(c.numCliente)}*`);
  if (c.telefono) lineas.push(`Tel *${_tel(c.telefono)}*`);

  if (esPago) {
    const monto = c.monto ? ` *${money(c.monto)}*` : '';
    const hora = c.hora ? ` a las *${c.hora}*` : '';
    lineas.push(`Prometió pagar${monto}${hora}`);
    // En un compromiso de pago la nota es contexto: va en cursiva,
    // debajo de lo que de verdad hay que verificar.
    const nota = _nota(c.nota);
    if (nota) lineas.push(`_${nota}_`);
  } else {
    // En una nota con fecha, el texto ES el pendiente. No se atenúa.
    lineas.push(_nota(c.nota, 160) || 'Sin texto');
    if (c.hora) lineas.push(`A las *${c.hora}*`);
  }

  if (c.diaPago) lineas.push(`_Su día de pago: ${_limpio(c.diaPago)}_`);

  return lineas.join('\n');
}

/**
 * El texto completo del aviso.
 *
 * @param {Array|null} pendientes  null = no se pudo leer Firebase.
 * @param {string} hoy             'YYYY-MM-DD' en hora de México.
 * @param {string} prefijo         se antepone al título (para la prueba).
 */
export function armarTexto(pendientes, hoy, prefijo = '') {
  const titulo = `🔔 *Convenios${prefijo}* · ${_fecha(hoy)}`;

  // No es lo mismo "no pude leer" que "no hay nada". Decirlo distinto
  // evita que un fallo de Firebase se lea como un día libre.
  if (pendientes === null) {
    return `${titulo}\n\nNo se pudo leer tus pendientes. Abre la app para verlos.`;
  }
  if (!pendientes.length) {
    return `${titulo}\n\nSin pendientes para hoy.`;
  }

  const atrasados = pendientes.filter(c => String(c.fecha || '') < hoy).length;
  const n = pendientes.length;
  const resumen = atrasados
    ? `_${n} pendiente${n === 1 ? '' : 's'} · ${atrasados} se pasó${atrasados === 1 ? '' : 'ron'} de fecha_`
    : `_${n} pendiente${n === 1 ? '' : 's'} para hoy_`;

  // Se van agregando bloques mientras quepan en la URL. Adaptativo y no
  // un número fijo de clientes, porque lo que decide es el largo real:
  // tres nombres de cuatro palabras con notas ocupan más que seis
  // nombres cortos sin nota. Un aviso incompleto sirve; uno que el
  // servidor rechaza por largo no llega y nadie se entera.
  const bloques = [];
  const cabeza = `${titulo}\n${resumen}\n\n`;
  let usado = _largoUrl(cabeza) + 60;   // 60 = margen para la coletilla
  for (const c of pendientes.slice(0, MAX_DETALLE)) {
    const b = _bloque(c, hoy);
    const costo = _largoUrl(b) + 4;
    if (usado + costo > MAX_URL) break;
    usado += costo;
    bloques.push(b);
  }

  const sobran = pendientes.length - bloques.length;
  let texto = cabeza + bloques.join('\n\n');
  if (sobran > 0) texto += `\n\n_y ${sobran} más — ábrelos en la app._`;
  return texto;
}
