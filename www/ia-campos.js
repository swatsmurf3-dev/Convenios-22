// ═══════════════════════════════════════════════════════════════
// ia-campos.js — lo que el gestor teclea deja de vivir SOLO en el DOM
// ═══════════════════════════════════════════════════════════════
//
// EL PROBLEMA QUE RESUELVE
// Hasta ahora, cada generador leía sus datos con
// `document.getElementById('ia-monto-manual').value` en el momento de
// generar. El input ERA el almacén. Eso tiene tres formas de fallar, y
// las tres se han visto o son inevitables:
//
//   1. Android devuelve cadena VACÍA en silencio. En un input numérico,
//      teclear "1,500" o "$800" hace que `.value` regrese "" — no un
//      valor raro que se pueda detectar, sino nada. El mensaje sale sin
//      monto y nadie se entera hasta que el cliente lo lee.
//
//   2. Un re-render borra lo tecleado. Cualquier panel que se vuelva a
//      pintar (cambiar un chip, por ejemplo) reemplaza el HTML del
//      input y con él lo que el gestor había escrito.
//
//   3. No hay dónde mirar. Si un mensaje salió con la cifra equivocada,
//      no queda rastro de qué había en el campo en ese momento.
//
// CÓMO LO RESUELVE
// Un almacén en memoria que se escribe en CADA tecla, por delegación:
// un solo escucha en `document` en vez de uno por input. Eso es lo que
// hace que sobreviva a los re-renders — no hay nada que volver a
// enganchar cuando el input se vuelve a crear.
//
// LA REGLA DE LECTURA, Y POR QUÉ ES ASÍ
// Gana lo que el gestor VE. Si el input existe y tiene texto, ese texto
// manda; el almacén solo entra cuando el input no existe o vino vacío.
// Al revés sería peligroso: un almacén que le ganara a la pantalla
// podría meter en el mensaje una cifra que el gestor ya borró.
//
// POR QUÉ HAY ÁMBITOS
// El monto manual está atado a UN cliente. Guardarlo sin más
// significaría que al abrir el siguiente cliente el campo sigue
// cargado con la cifra del anterior — y ahí no hay error visible: el
// mensaje sale completo, coherente y con el monto de otra persona. Por
// eso los campos `ia-` se guardan bajo la llave del cliente abierto, y
// cambiar de cliente cambia de cajón. Los campos `dir-` y `resp-` no
// dependen de un cliente de la base: van en un ámbito fijo.
//
// NO se persiste en localStorage a propósito. Un monto tecleado ayer
// no debe reaparecer mañana en el crédito de otra persona.
// ═══════════════════════════════════════════════════════════════

// clave: `${ámbito}::${id}` → texto tal cual se tecleó
const _almacen = new Map();

// Los ids que este módulo vigila. Estar en la lista es lo que hace que
// un campo se guarde; lo que no está aquí se ignora por completo.
const CAMPOS = [
  // ficha del cliente (ámbito = cliente abierto)
  'ia-monto-manual', 'ia-atraso-manual', 'ia-lineas-custom', 'ia-telefono',
  'ia-neg-input',
  // ── EL PAGO SUGERIDO (v359) ───────────────────────────────────────
  // Prefijo `ia-` a propósito: es del cliente abierto, como el monto.
  // Sin ámbito, abrir al siguiente cliente dejaría en pantalla la cifra
  // del anterior y el mensaje saldría completo, coherente y pidiéndole
  // a esta persona la cantidad de otra — el mismo fallo invisible que
  // ya describe la cabecera de este archivo para `ia-monto-manual`.
  'ia-pago-sugerido',
  // ── LA REFERENCIA DE ESTE CLIENTE (v325) ──────────────────────────
  // Ámbito de cliente, con prefijo `ia-`, y es exactamente lo que hace
  // falta: la referencia de Rafael es de Rafael. Sin ámbito, abrir al
  // siguiente cliente y tocar Enviar mandaría el recado al teléfono de
  // la referencia del anterior — y ese error no se ve, porque el
  // mensaje sale completo y correcto, solo que a otra persona.
  //
  // NO tienen input en el HTML a propósito: el chip de Referencia solo
  // existe en la pantalla nativa, así que estos campos viven en el
  // almacén y de ahí los lee campoTexto(). Es el camino que ya se
  // abrió para `dir-cuenta`.
  //
  // v327: 'ia-ref-contexto' entra por lo mismo. Faltó al añadirlo y lo
  // cazó herramientas/conexiones-mensaje.py: _msgSet escribía en un id
  // que no tiene input y que este módulo no vigilaba, o sea que lo
  // tecleado se perdía en el camino sin que nada fallara. Es el fallo
  // de `dir-cuenta` otra vez, y la lista es la única puerta.
  'ia-ref-tel', 'ia-ref-nombre', 'ia-ref-contexto',
  // ── LA OFERTA Y LOS DETALLES, TAMBIÉN POR CLIENTE (v421) ──────────
  // Vivían en una variable del módulo y en su <textarea>, fuera de esta
  // lista: resetPanelIA los limpiaba, pero en la app no corre (la hoja
  // nativa se abre antes), así que la liquidación capturada para un
  // cliente pasaba al siguiente —dentro de "el banco autorizó
  // exactamente esto"— y los detalles también. En esta lista cambian de
  // cajón con el cliente, como el monto. La hoja de Kotlin (MensajeHoja)
  // los guarda igual.
  'ia-contexto', 'ia-oferta',
  // mensajes directos (ámbito fijo)
  'dir-nombre', 'dir-telefono', 'dir-cuenta', 'dir-monto', 'dir-dias', 'dir-detalle',
  // La oferta autorizada del PAX. Ámbito 'suelto' como el resto de los
  // `dir-`: esta pantalla no cuelga de un cliente de la cartera, y quien
  // decide cuándo se vacía es limpiarDirecto(), no el cambio de cliente.
  'dir-oferta',
  'dir-lineas-custom', 'dir-neg-input',
  // asistente de respuesta legal (ámbito fijo)
  'resp-input', 'resp-lineas-custom',
];
const _vigilados = new Set(CAMPOS);

// Qué ámbito le toca a cada campo. Los `ia-` siguen al cliente abierto;
// el resto vive en un cajón fijo.
function _ambito(id) {
  if (id.indexOf('ia-') === 0) {
    const wk = (typeof window !== 'undefined' && window._wk) ? String(window._wk) : '';
    return 'cliente:' + (wk || 'sin-cliente');
  }
  return 'suelto';
}

const _llave = (id) => _ambito(id) + '::' + id;

// ── El cambio de cliente, que es donde estaba el peligro de verdad ───
// Guardar por cliente no basta: el INPUT sigue mostrando la cifra del
// cliente anterior, y la regla de lectura dice que gana lo que se ve.
// O sea que sin esto, abrir el siguiente cliente y generar habría usado
// el monto del anterior — y ese error no se nota: el mensaje sale
// completo, coherente y con el dinero de otra persona.
//
// Al detectar que el cliente abierto cambió, se vacían en pantalla los
// campos `ia-`. El almacén NO se toca: cada cliente conserva lo suyo,
// así que volver al anterior lo recupera tal cual.
let _ultimoCliente = null;
function _sincronizarAmbito() {
  const actual = _ambito('ia-');
  if (_ultimoCliente === null) { _ultimoCliente = actual; return; }
  if (_ultimoCliente === actual) return;
  _ultimoCliente = actual;
  if (typeof document === 'undefined') return;
  for (const id of CAMPOS) {
    if (id.indexOf('ia-') !== 0) continue;
    const el = document.getElementById(id);
    if (el) el.value = '';
  }
}

/**
 * Un solo escucha para todos los campos, en la fase de captura.
 *
 * Por delegación y no input por input: los paneles se vuelven a pintar
 * constantemente, y enganchar cada input obligaría a acordarse de
 * volver a hacerlo después de cada render. Con esto no hay nada que
 * recordar — el escucha vive en `document`, que nunca se re-pinta.
 */
export function instalarCampos() {
  if (typeof document === 'undefined') return;
  if (document._camposInstalados) return;   // idempotente: se puede llamar de más
  document._camposInstalados = true;
  const guardar = (ev) => {
    const el = ev && ev.target;
    if (!el || !el.id || !_vigilados.has(el.id)) return;
    _almacen.set(_llave(el.id), String(el.value == null ? '' : el.value));
  };
  document.addEventListener('input', guardar, true);
  document.addEventListener('change', guardar, true);
}

/**
 * El texto de un campo. Gana lo que se ve en pantalla; el almacén es
 * el respaldo para cuando el input no existe o devolvió vacío.
 */
export function campoTexto(id) {
  _sincronizarAmbito();
  const el = (typeof document !== 'undefined') ? document.getElementById(id) : null;
  const enPantalla = el ? String(el.value == null ? '' : el.value) : '';
  if (enPantalla.trim() !== '') return enPantalla;
  const guardado = _almacen.get(_llave(id));
  return guardado == null ? '' : guardado;
}

/**
 * ESCRIBE UN CAMPO — en pantalla si existe, y SIEMPRE en el almacén.
 *
 * Existe por un silencio real. La pantalla nativa de Mensaje devuelve
 * lo capturado con `_msgSet(id, valor)`, que solo hacía
 * `getElementById(id).value = …`. Si el input no existe, no pasa nada
 * y nadie se entera: el gestor teclea el número de cuenta de veinte
 * dígitos, viaja bien por el puente, y se pierde en la última línea.
 * `dir-cuenta` llevaba así desde que la pantalla nativa se hizo cargo
 * de Mensajes Directos — el mensaje salía sin cuenta y con
 * `sinCuenta:true`, que es lo contrario de lo que se pidió.
 *
 * El respaldo ya estaba escrito en la cabecera de campoTexto(): «el
 * almacén es el respaldo para cuando el input no existe». Lo que
 * faltaba era poder ESCRIBIRLO desde fuera. Ahora se puede.
 *
 * Solo se guardan los ids de CAMPOS: lo que no está vigilado no tiene
 * ámbito y guardarlo sería inventarse uno.
 */
export function campoEscribir(id, valor) {
  _sincronizarAmbito();
  const v = (valor == null) ? '' : String(valor);
  if (typeof document !== 'undefined') {
    const el = document.getElementById(id);
    if (el) el.value = v;
  }
  if (_vigilados.has(id)) _almacen.set(_llave(id), v);
}

/**
 * El número de un campo. Quita todo lo que no sea dígito, así que
 * "1,500", "$800" y "800 pesos" dan lo mismo. Devuelve 0 cuando no hay
 * un número positivo — nunca NaN, que se colaba a los prompts.
 */
export function campoNum(id) {
  const n = parseInt(campoTexto(id).replace(/[^\d]/g, ''), 10);
  return (isFinite(n) && n > 0) ? n : 0;
}

/**
 * Vuelve a poner en pantalla lo que el gestor había tecleado.
 *
 * Se llama después de re-pintar un panel: el input recién creado está
 * vacío y el almacén sí tiene el dato. Solo rellena los que están
 * vacíos, para no pisar nada que ya se haya escrito.
 */
export function camposRestaurar() {
  _sincronizarAmbito();
  if (typeof document === 'undefined') return;
  for (const id of CAMPOS) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (String(el.value == null ? '' : el.value).trim() !== '') continue;
    const guardado = _almacen.get(_llave(id));
    if (guardado != null && guardado !== '') el.value = guardado;
  }
}

/**
 * Borra campos por prefijo, en el ámbito que les toca, y también los
 * vacía en pantalla. Lo usan las funciones de limpiar formulario: sin
 * esto, limpiar el formulario dejaría el dato vivo en el almacén y
 * volvería a aparecer al siguiente render.
 */
export function camposLimpiar(prefijo) {
  for (const id of CAMPOS) {
    if (prefijo && id.indexOf(prefijo) !== 0) continue;
    _almacen.delete(_llave(id));
    if (typeof document !== 'undefined') {
      const el = document.getElementById(id);
      if (el) el.value = '';
    }
  }
}

/**
 * Lo que hay guardado ahora mismo, para diagnóstico. Cuando un mensaje
 * salga con una cifra rara, esto es lo que dice qué había en el campo
 * en ese momento — que es justo lo que antes no quedaba en ningún lado.
 */
export function camposVolcado() {
  const o = {};
  for (const [k, v] of _almacen) if (v !== '') o[k] = v;
  return o;
}
