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

// Largo máximo de la URL completa ya codificada.
//
// Estuvo en 1800 por el tope clásico de 2048, pero ese límite es de
// NAVEGADORES y proxies viejos: aquí la petición va de un servidor de
// Netlify al de CallMeBot, sin navegador de por medio. Apache y nginx
// admiten 8 KB de línea de petición por omisión, así que 2800 deja un
// margen amplio y permite meter domicilio y zona sin recortar tanto.
//
// No se sube más porque el modo de fallar es feo: si el servidor
// rechaza la URL por larga, no llega NADA y el aviso de ese día se
// pierde entero.
const MAX_URL = 2800;

// Tope duro de bloques, además del de largo. Un aviso con veinte
// clientes no se lee en la calle aunque quepa.
const MAX_DETALLE = 10;

/** Lo que ocupa este texto una vez codificado dentro de la URL. */
function _codificado(texto) {
  return encodeURIComponent(texto || '').length;
}

/** Lo fijo de la URL: host, ruta, teléfono y apikey. Se cuenta UNA vez.
 *
 *  Estuvo sumándose por cada renglón, y el efecto era silencioso: el
 *  aviso se cortaba mucho antes de lo necesario y parecía que no cabía
 *  más. Solo se notó comparando cuántos clientes entraban contra
 *  cuántos deberían. */
const BASE_URL_FIJA = 90;

/** Lo que ocuparía este texto dentro de la URL final, él solo. */
function _largoUrl(texto) {
  return BASE_URL_FIJA + _codificado(texto);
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
 * A quién va dirigido el aviso.
 *
 * Lleva el nombre del GESTOR y no el de la app. "Convenios" es a la vez
 * el nombre del programa y el tipo de cliente, así que un aviso
 * encabezado "Convenios" y con una sección "PAGAN HOY · CONVENIO"
 * dentro se leía como si todo fuera lo mismo.
 *
 * Y hay una razón que pesa más que la claridad: todos los gestores
 * reciben el mismo formato desde el mismo servidor. Con el nombre
 * puesto, un mensaje que llegara al teléfono equivocado se detecta al
 * instante en vez de pasar por bueno.
 */
// La llave del talon 05 es JOSUE y el gestor es Guillermo Garza. El
// apellido no cambio, asi que el encabezado sigue diciendo "Gestor Garza"
// y es correcto. Ver el comentario de callmebot.mjs.
// El talon 06 encabeza "Gestor Pruebas" y no "Gestor Ubaldo": es la
// cartera de ensayo de Angel y va al mismo telefono que el talon 01. Dos
// avisos identicos en el mismo WhatsApp no se distinguirian, que es justo
// lo que este encabezado existe para evitar.
const APELLIDOS = {
  ANGEL: 'Ubaldo', GARCIA: 'García', ROMERO: 'Romero',
  CAMACHO: 'Camacho', JOSUE: 'Garza', ANGELDOS: 'Pruebas',
};

export function encabezado(hoy, gestor, prefijo = '') {
  const quien = APELLIDOS[gestor] || gestor || '';
  return `🔔 *Gestor ${quien}${prefijo}* · ${_fecha(hoy)}`;
}

/**
 * La sección de compromisos: lo que los clientes prometieron.
 *
 * @param {Array} pendientes
 * @param {string} hoy
 * @param {number} espacio  caracteres de URL disponibles para esta sección.
 * @returns {string} vacío si no hay nada que decir.
 */
export function bloqueCompromisos(pendientes, hoy, espacio) {
  if (!pendientes || !pendientes.length) return '';

  const n = pendientes.length;
  const atrasados = pendientes.filter(c => String(c.fecha || '') < hoy).length;
  const resumen = atrasados
    ? `_${n} pendiente${n === 1 ? '' : 's'} · ${atrasados} se pasó${atrasados === 1 ? '' : 'ron'} de fecha_`
    : `_${n} pendiente${n === 1 ? '' : 's'} para hoy_`;

  const cabeza = `🤝 *LO QUE PROMETIERON*\n${resumen}\n\n`;

  // Se van agregando bloques mientras quepan. Adaptativo y no un número
  // fijo de clientes, porque lo que decide es el largo real: tres
  // nombres de cuatro palabras con notas ocupan más que seis nombres
  // cortos sin nota.
  const bloques = [];
  let usado = _codificado(cabeza) + 60;
  for (const c of pendientes.slice(0, MAX_DETALLE)) {
    const b = _bloque(c, hoy);
    const costo = _codificado(b) + 4;
    if (usado + costo > espacio) break;
    usado += costo;
    bloques.push(b);
  }

  const sobran = n - bloques.length;
  let texto = cabeza + bloques.join('\n\n');
  if (sobran > 0) texto += `\n\n_y ${sobran} más — ábrelos en la app._`;
  return texto;
}

// ═══════════════════════════════════════════════════════════════════
// SECCIÓN DE CONVENIOS QUE PAGAN HOY
// ═══════════════════════════════════════════════════════════════════
// A diferencia de los compromisos, aquí el número de clientes puede ser
// grande: la cartera se reparte entre los días de la semana, así que un
// día cargado puede traer decenas. Un WhatsApp con cuarenta nombres no
// se lee en la calle y además no cabe en la URL.
//
// Por eso el bloque se construye al revés que el de compromisos:
// primero el resumen —que ya es accionable por sí solo— y después
// tantos clientes como quepan, empezando por los VENCIDOS. Un cliente
// al corriente que paga en tienda no necesita tu atención; uno con tres
// semanas de atraso sí. Lo que no cabe se cuenta, no se pierde.

/**
 * El domicilio, compactado.
 *
 * El importador de Excel guarda la dirección con las etiquetas tal como
 * vienen del sistema: "CALLE HIDALGO Número: 45 Colonia: JUAREZ C.P:
 * 89000". Eso son unos 20 caracteres de palabras que no aportan nada
 * —cualquiera sabe que 45 es el número y JUAREZ la colonia— y en un
 * aviso donde el espacio decide cuántos clientes caben, esos 20
 * caracteres son casi un cliente más.
 *
 * Queda: "CALLE HIDALGO 45, JUAREZ, CP 89000".
 *
 * Si el formato no coincide, se devuelve tal cual: mejor una dirección
 * fea que una dirección rota.
 */
function _domicilio(t) {
  let d = _limpio(t);
  if (!d) return '';
  d = d
    .replace(/\s*Número:\s*/gi, ' ')
    .replace(/\s*Numero:\s*/gi, ' ')
    .replace(/\s*Colonia:\s*/gi, ', ')
    .replace(/\s*C\.?P\.?:\s*/gi, ', CP ')
    .replace(/\s+,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return d.length > 64 ? d.slice(0, 63).trimEnd() + '…' : d;
}

/**
 * El bloque de un convenio que paga hoy.
 *
 * DELIBERADAMENTE DISTINTO al bloque de compromisos, porque los dos
 * llegan en el mismo mensaje y confundirlos tiene consecuencias: un
 * compromiso es una promesa concreta que el cliente hizo, y un convenio
 * es el cobro semanal de siempre. Se abordan distinto.
 *
 * Las diferencias son de forma, no de adorno:
 *   · Los compromisos ponen el nombre solo y el detalle debajo en
 *     renglones con etiqueta ("Cliente", "Tel", "Prometió pagar").
 *   · Aquí el nombre lleva la ZONA al lado, y los datos van en
 *     renglones marcados con icono en vez de con palabra. Se distinguen
 *     de un vistazo aunque se lean seguidos.
 *
 * El icono de cabecera lo dice todo antes de leer: ⚠️ con atraso,
 * 📄 al corriente.
 */
function _bloqueConvenio(c) {
  const lineas = [];
  const zona = _limpio(c.zona);
  lineas.push(`${c.atraso > 0 ? '⚠️' : '📄'} *${_limpio(c.nombre)}*${zona ? `  ·  _${zona}_` : ''}`);

  const dom = _domicilio(c.domicilio);
  if (dom) lineas.push(`📍 ${dom}`);

  const id = [];
  if (c.numCliente) id.push(`🆔 ${_limpio(c.numCliente)}`);
  if (c.telefono) id.push(`📞 ${_tel(c.telefono)}`);
  if (id.length) lineas.push(id.join('  ·  '));

  const plata = [];
  if (c.cuota) plata.push(`💰 *${money(c.cuota)}*`);
  if (c.atraso > 0) plata.push(`*${c.atraso} sem de atraso*`);
  if (plata.length) lineas.push(plata.join('  ·  '));

  return lineas.join('\n');
}

/**
 * @param {Array} convenios  ya ordenados: vencidos primero.
 * @param {number} espacio   caracteres de URL disponibles.
 * @returns {{texto:string, incluidos:Array}}  incluidos = los que
 *          entraron y por tanto hay que marcar como avisados. Los que
 *          no caben NO se marcan: así vuelven a salir la semana que
 *          viene en vez de desaparecer sin que nadie los viera.
 */
export function bloqueConvenios(convenios, espacio) {
  if (!convenios || !convenios.length) return { texto: '', incluidos: [] };

  const vencidos = convenios.filter(c => c.atraso > 0).length;
  const n = convenios.length;
  const cabeza = `━━━━━━━━━━━━━━\n📋 *PAGAN HOY · CONVENIO*\n_${n} cliente${n === 1 ? '' : 's'}`
    + (vencidos ? ` · ${vencidos} con atraso_` : '_');

  const lineas = [];
  let usado = _codificado(cabeza) + 60;
  const incluidos = [];
  for (const c of convenios) {
    const l = _bloqueConvenio(c);
    const costo = _codificado(l) + 4;
    if (usado + costo > espacio) break;
    usado += costo;
    lineas.push(l);
    incluidos.push(c);
  }

  let texto = cabeza + '\n\n' + lineas.join('\n\n');
  const sobran = n - lineas.length;
  if (sobran > 0) texto += `\n\n_y ${sobran} más — ábrelos en la app._`;
  return { texto, incluidos };
}

// ═══════════════════════════════════════════════════════════════════
// EL MENSAJE COMPLETO
// ═══════════════════════════════════════════════════════════════════
// Un solo sitio arma el mensaje, y lo usan tanto el envío automático
// como el de prueba. Si estuviera duplicado, probar dejaría de probar
// lo que de verdad se manda.
//
// EL REPARTO DEL ESPACIO tiene un orden y un motivo: primero el
// encabezado, después los compromisos, y los convenios ocupan lo que
// sobre. Un compromiso es una promesa concreta con fecha y hay pocos;
// los convenios son el ciclo semanal y pueden ser decenas. Si
// compitieran por igual, una lista larga de convenios podría dejar
// fuera la promesa que el cliente hizo ayer.

/**
 * @param {Object} p
 * @param {Array|null} p.pendientes  compromisos sin avisar. null = no se pudo leer.
 * @param {Array|null} p.convenios   clientes que pagan hoy. null = no se pudo leer.
 * @param {string} p.hoy             'YYYY-MM-DD' en hora de México.
 * @param {string} p.gestor          la llave del gestor en mayúsculas
 *                                  (ver GESTORES en callmebot.mjs).
 * @param {string} [p.prefijo]       se añade al nombre (para la prueba).
 * @returns {{texto:string, conveniosIncluidos:Array}}
 */
export function componer({ pendientes, convenios, hoy, gestor, prefijo = '' }) {
  const cab = encabezado(hoy, gestor, prefijo);
  const disponible = MAX_URL - BASE_URL_FIJA - _codificado(cab) - 40;

  // No es lo mismo "no pude leer" que "no hay nada". Decirlo distinto
  // evita que un fallo de Firebase se lea como un día libre.
  if (pendientes === null && convenios === null) {
    return { texto: `${cab}\n\nNo se pudo leer tu cartera. Abre la app.`, conveniosIncluidos: [] };
  }

  const secCompromisos = bloqueCompromisos(pendientes, hoy, disponible);
  const espacio = disponible - _codificado(secCompromisos);
  const secConvenios = bloqueConvenios(convenios, espacio);

  const partes = [cab, secCompromisos, secConvenios.texto].filter(Boolean);
  if (partes.length === 1) {
    return { texto: `${cab}\n\nSin pendientes ni cobros de convenio para hoy.`, conveniosIncluidos: [] };
  }
  return { texto: partes.join('\n\n'), conveniosIncluidos: secConvenios.incluidos };
}
