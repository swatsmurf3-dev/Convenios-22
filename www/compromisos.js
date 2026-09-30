// ═══════════════════════════════════════════════════════════════════════
// compromisos.js — lo que un cliente prometió y lo que hay que recordar
// Conv·AU / Convenios · Controla Mx
//
// QUÉ ES
// Dos cosas con fecha que hoy viven en la cabeza del gestor:
//   · COMPROMISO DE PAGO — "el jueves le pago", con monto y hora.
//   · NOTA CON FECHA      — "está después de las 6", "el sábado está su
//                            esposa", "me trae el comprobante el lunes".
//
// LO QUE ESTE ARCHIVO NO HACE TODAVÍA
// No avisa. Este es el paso 2 de seis: crea, lista, cierra y borra. La
// notificación y la campanita llegan en los pasos 3, 4 y 5. Se entrega
// así a propósito — cada paso deja algo que se puede probar en campo
// antes de construir encima.
//
// POR QUÉ EN FIREBASE Y NO EN localStorage
// Misma razón que el recibo de importación, que ya costó una corrección:
// lo que vive en el teléfono no sobrevive a una reinstalación ni se ve
// desde ningún otro lado. Un compromiso perdido es una promesa que el
// cliente sí recuerda y el gestor no.
//
// LA MARCA DE INCUMPLIMIENTO NO SE DUPLICA
// El estado vive aquí y la ficha lo lee. No se escribe un segundo
// registro en el nodo del cliente: eso serían dos copias de la misma
// verdad esperando a desincronizarse, que es exactamente el problema
// que ya está anotado en la cabecera de ia-guardrail.js.
// ═══════════════════════════════════════════════════════════════════════

export const BUILD_COMPROMISOS = 'compromisos v1 · crear, listar, cerrar, borrar';

// Estados posibles. 'vencido' es para notas que se les pasó el día;
// 'incumplido' es exclusivo de compromisos de pago, y es el único que
// más adelante entra al prompt.
export const ESTADOS = ['pendiente', 'cumplido', 'incumplido', 'vencido'];

export const TIPOS = [
  { v: 'pago', l: 'Compromiso de pago', color: 'var(--brand)',
    ayuda: 'El cliente prometió pagar. Lleva monto.' },
  { v: 'nota', l: 'Nota con fecha', color: 'var(--muted)',
    ayuda: 'Recordatorio tuyo: volver, buscar a alguien, un pendiente.' },
];

// ── Fechas ───────────────────────────────────────────────────────────
// Todo en hora local del teléfono y en texto 'YYYY-MM-DD'. Nada de
// toISOString(): esa convierte a UTC y en México (UTC−6) manda al día
// anterior todo lo que se capture antes de las 6 de la mañana.
export function hoyStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fechaLegible(fecha, hora) {
  if (!fecha) return '';
  // v421: una fecha que no es texto (un número, un objeto) se lee como su
  // texto. Antes `fecha.split` lanzaba: la campana se quedaba con lo de
  // antes y los pendientes del cliente no abrían.
  const f = String(fecha);
  const [a, m, d] = f.split('-').map(Number);
  const dt = new Date(a, m - 1, d);
  const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const hoy = hoyStr();
  let cuando;
  if (f === hoy) cuando = 'Hoy';
  else {
    const manana = new Date(); manana.setDate(manana.getDate() + 1);
    const mStr = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}`;
    // v421: una fecha que no se deja leer (sin año, mes y día que den un
    // día) se enseña como está guardada; antes salía «undefined undefined
    // undefined».
    if (f === mStr) cuando = 'Mañana';
    else if (isNaN(dt.getTime())) cuando = f;
    else cuando = `${DIAS[dt.getDay()]} ${d} ${MESES[m - 1]}`;
  }
  return hora ? `${cuando} · ${hora}` : cuando;
}

/** Un pendiente cuya fecha ya pasó. Se calcula, no se guarda: guardarlo
 *  obligaría a reescribir el registro cada medianoche. */
export function estaVencido(cmp) {
  return cmp && cmp.estado === 'pendiente' && String(cmp.fecha || '') < hoyStr();
}

// ── Escritura ────────────────────────────────────────────────────────
// Se usan los wrappers que index.html ya expone (window.ref/push/update/
// remove) en vez de importar el SDK aquí. Esos wrappers son la única
// puerta a Firebase del proyecto y ya están probados; abrir una segunda
// sería duplicar la conexión y el manejo de sesión.

function _refCompromisos() {
  if (!window.ref || !window.db) return null;
  return window.ref(window.db, 'compromisos');
}

/**
 * El espejo de las escrituras (v417): justo después de que Firebase
 * aceptó una escritura, le manda a Kotlin (Escrituras.kt) los
 * parámetros, el instante y lo que se escribió, y Kotlin lo recalcula y
 * lo compara SIN USARLO. La puerta es window._espejoEscritura de
 * index.html; ver su comentario.
 *
 * El instante sale del propio registro (Date.parse de creadoEn o
 * cerradoEn): es el milisegundo exacto que usó el `new Date()` de la
 * escritura. Un Date.now() aparte podría caer un milisegundo después.
 *
 * NUNCA estorba: sin await, en try/catch, y si index.html no lo expone
 * no hace nada. Va dentro del try de cada escritura, así que no puede
 * lanzar: si lanzara, el catch diría que no se guardó algo que sí.
 */
function _espejoCmp(op, params, ahoraMs, tipo, ruta, valor) {
  try {
    if (typeof window._espejoEscritura !== 'function') return;
    window._espejoEscritura(op, { antes: null, params, ahoraMs }, tipo, ruta, valor);
  } catch (e) { /* el espejo mira; nunca tumba una escritura */ }
}

/**
 * La escritura en sí (v417, segundo tramo): va por
 * window._escribirNativoOWeb de index.html, que se la da a Kotlin y, si
 * Kotlin no la escribe (difiere, sin sesión nativa, sin plugin), la
 * hace con `web` —el push/update de siempre— y la manda al espejo.
 * Devuelve lo mismo que `web`. Si index.html todavía no lo expone, es
 * el camino de siempre más el espejo.
 */
async function _escribirCmp(op, params, ahoraMs, tipo, ruta, valor, web) {
  if (typeof window._escribirNativoOWeb === 'function') {
    return window._escribirNativoOWeb(op, { antes: null, params, ahoraMs }, tipo, ruta, valor, web);
  }
  const r = await web();
  _espejoCmp(op, params, ahoraMs, tipo, ruta, valor);
  return r;
}

/**
 * Guarda un pendiente nuevo.
 * @returns {Promise<string|null>} la clave de Firebase, o null si falló.
 */
export async function crearCompromiso(datos) {
  const R = _refCompromisos();
  if (!R || !window.push) { console.warn('[compromisos] Firebase no está listo'); return null; }

  const clienteKey = String(datos.clienteKey || '').trim();
  const tipo = (datos.tipo === 'nota') ? 'nota' : 'pago';
  const fecha = String(datos.fecha || '').trim();
  if (!clienteKey || !fecha) { console.warn('[compromisos] faltan cliente o fecha'); return null; }

  // El monto se normaliza aquí y no en el formulario: en Android un
  // input type=number con formato ("1,050") devuelve cadena vacía, así
  // que el campo es de texto y la limpieza tiene que pasar sí o sí por
  // este punto. Es el mismo cuidado que ya se toma en los generadores.
  let monto = null;
  if (tipo === 'pago') {
    const n = parseFloat(String(datos.monto == null ? '' : datos.monto).replace(/[^\d.]/g, ''));
    if (isFinite(n) && n > 0) monto = Math.round(n);
  }

  const registro = {
    clienteKey,
    tipo,
    fecha,
    hora: String(datos.hora || '').trim() || null,
    monto,
    nota: String(datos.nota || '').trim(),
    estado: 'pendiente',
    creadoEn: new Date().toISOString(),
    cerradoEn: null,
  };

  try {
    const nuevo = await _escribirCmp('crearCompromiso', datos, Date.parse(registro.creadoEn), 'push', 'compromisos', registro, () => window.push(R, registro));
    return nuevo && nuevo.key ? nuevo.key : null;
  } catch (e) {
    console.warn('[compromisos] no se pudo guardar:', e);
    return null;
  }
}

/** Cierra un pendiente. Para tipo 'pago' el incumplimiento es
 *  'incumplido'; para 'nota' es 'vencido' — la nota no reprocha nada. */
export async function cerrarCompromiso(key, estado) {
  if (!window.ref || !window.db || !window.update) return false;
  if (!ESTADOS.includes(estado)) return false;
  try {
    const escrito = { estado, cerradoEn: new Date().toISOString() };
    await _escribirCmp('cerrarCompromiso', { key, estado }, Date.parse(escrito.cerradoEn), 'update', 'compromisos/' + key, escrito, () => window.update(window.ref(window.db, 'compromisos/' + key), escrito));
    return true;
  } catch (e) {
    console.warn('[compromisos] no se pudo cerrar:', e);
    return false;
  }
}

/**
 * Devuelve un pendiente cerrado al estado abierto.
 *
 * POR QUÉ EXISTE — "Cumplió" y "No cumplió" están uno junto al otro y el
 * gestor los toca con una mano, en la calle. Equivocarse es cuestión de
 * un dedo. Y aquí equivocarse no es cosmético: un 'incumplido' falso
 * entra al prompt del paso 6 y hace que el mensaje le eche en cara al
 * cliente un acuerdo que sí cumplió.
 *
 * Se limpia cerradoEn para que el registro no quede diciendo que se
 * cerró y a la vez que está abierto.
 */
export async function reabrirCompromiso(key) {
  if (!window.ref || !window.db || !window.update) return false;
  try {
    const escrito = { estado: 'pendiente', cerradoEn: null };
    await _escribirCmp('reabrirCompromiso', { key }, Date.now(), 'update', 'compromisos/' + key, escrito, () => window.update(window.ref(window.db, 'compromisos/' + key), escrito));
    return true;
  } catch (e) {
    console.warn('[compromisos] no se pudo reabrir:', e);
    return false;
  }
}

/** Borrar existe por dos razones. La primera: editar es borrar y
 *  recrear, y sin esto una fecha mal tecleada sería permanente hasta que
 *  el aviso llegara a destiempo. La segunda apareció probando en campo:
 *  un pendiente CERRADO tampoco se podía borrar, así que una prueba
 *  hecha sobre un cliente real le dejaba un incumplimiento falso pegado
 *  para siempre — y de ahí a los mensajes que genera la IA. Por eso
 *  Borrar está en las dos, en las abiertas y en las cerradas. */
export async function borrarCompromiso(key) {
  if (!window.ref || !window.db || !window.remove) return false;
  try {
    await window.remove(window.ref(window.db, 'compromisos/' + key));
    return true;
  } catch (e) {
    console.warn('[compromisos] no se pudo borrar:', e);
    return false;
  }
}

// ── Lectura ──────────────────────────────────────────────────────────
// El espejo en memoria lo mantiene el listener que instala index.html
// (window._compromisosListen). Aquí solo se consulta, igual que los
// módulos IA consultan window.DB sin abrir su propia conexión.

export function todos() {
  return window._COMPROMISOS || {};
}

/** Los abiertos de un cliente, del más próximo al más lejano. */
// Clave de orden: fecha + hora, y los SIN hora al final de su día.
// Con hora vacía la comparación de texto los mandaba antes que los de
// las 09:00, que es al revés de lo útil: un "está después de las 6" es
// una restricción de reloj y manda; un pendiente sin hora vale para
// cualquier momento del día, así que estorba menos abajo.
function _orden(x) {
  return String(x.fecha || '') + (x.hora ? String(x.hora) : '99:99');
}

export function abiertosDe(clienteKey) {
  const t = todos();
  return Object.keys(t)
    .filter(k => t[k] && t[k].clienteKey === clienteKey && t[k].estado === 'pendiente')
    .map(k => ({ key: k, ...t[k] }))
    .sort((a, b) => _orden(a).localeCompare(_orden(b)));
}

/** Todo lo de un cliente, abierto o cerrado, del más reciente al más
 *  viejo. Lo usa la ficha para mostrar el historial. */
export function historialDe(clienteKey) {
  const t = todos();
  return Object.keys(t)
    .filter(k => t[k] && t[k].clienteKey === clienteKey)
    .map(k => ({ key: k, ...t[k] }))
    .sort((a, b) => String(b.creadoEn || '').localeCompare(String(a.creadoEn || '')));
}

/** Los que caen hoy y siguen abiertos, más los que ya se pasaron. Es lo
 *  que la campanita va a contar en el paso 3. */
export function pendientesDeHoy() {
  const t = todos();
  const hoy = hoyStr();
  return Object.keys(t)
    .filter(k => t[k] && t[k].estado === 'pendiente' && String(t[k].fecha || '') <= hoy)
    .map(k => ({ key: k, ...t[k] }))
    .sort((a, b) => _orden(a).localeCompare(_orden(b)));
}

/** Los que se resolvieron HOY, para la sección gris al final del panel.
 *  "Hoy" se decide con la fecha LOCAL del cierre, no cortando el ISO:
 *  cerradoEn es toISOString() (UTC), y en México (UTC−6) un cierre de
 *  las 7 de la tarde ya trae fecha de mañana en UTC — el mismo hoyo de
 *  zona horaria que la cabecera de este archivo prohíbe para `fecha`. */
export function resueltosDeHoy() {
  const t = todos();
  const hoy = hoyStr();
  return Object.keys(t)
    .filter(k => {
      const c = t[k];
      if (!c || c.estado === 'pendiente' || !c.cerradoEn) return false;
      const d = new Date(c.cerradoEn);
      if (isNaN(d.getTime())) return false;
      const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      return local === hoy;
    })
    .map(k => ({ key: k, ...t[k] }))
    .sort((a, b) => String(b.cerradoEn || '').localeCompare(String(a.cerradoEn || '')));
}

/** Compromisos de pago que quedaron incumplidos. El paso 6 lo usará para
 *  el prompt; hoy solo alimenta la ficha. */
export function incumplidosDe(clienteKey) {
  const t = todos();
  return Object.keys(t)
    .filter(k => t[k] && t[k].clienteKey === clienteKey && t[k].tipo === 'pago' && t[k].estado === 'incumplido')
    .map(k => ({ key: k, ...t[k] }))
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
}

// ═══════════════════════════════════════════════════════════════════════
// FORMULARIO Y LISTA — el modal que abre la ficha del cliente
// ═══════════════════════════════════════════════════════════════════════

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const money = (n) => (n == null || !isFinite(n)) ? '' : '$' + Number(n).toLocaleString('es-MX');

function _fila(cmp) {
  const vencido = estaVencido(cmp);
  const abierto = cmp.estado === 'pendiente';
  const tipoObj = TIPOS.find(t => t.v === cmp.tipo) || TIPOS[0];

  const etiqueta = abierto
    ? (vencido ? '<span style="color:var(--red);font-weight:600">Se pasó</span>' : '')
    : (cmp.estado === 'cumplido'
        ? '<span style="color:var(--green);font-weight:600">Cumplió</span>'
        : '<span style="color:var(--red);font-weight:600">No cumplió</span>');

  return `
    <div style="padding:11px 12px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px;
                ${abierto ? '' : 'opacity:.55'}">
      <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap">
        <strong style="font-size:13px;color:${tipoObj.color}">${esc(tipoObj.l)}</strong>
        ${cmp.monto ? `<span style="font-family:'DM Mono',monospace;font-size:13px">${money(cmp.monto)}</span>` : ''}
        <span style="margin-left:auto;font-size:11.5px">${etiqueta}</span>
      </div>
      <div style="font-size:12.5px;color:var(--ink2);margin-top:3px">${esc(fechaLegible(cmp.fecha, cmp.hora))}</div>
      ${cmp.nota ? `<div style="font-size:12px;color:var(--muted);margin-top:5px">${esc(cmp.nota)}</div>` : ''}
      <div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap">
      ${abierto ? `
        <button class="btn btn-success" style="font-size:11.5px;padding:6px 11px"
                onclick="window.cerrarCompromisoUI('${cmp.key}','cumplido')">Cumplió</button>
        <button class="btn btn-ghost" style="font-size:11.5px;padding:6px 11px"
                onclick="window.cerrarCompromisoUI('${cmp.key}','${cmp.tipo === 'pago' ? 'incumplido' : 'vencido'}')">No cumplió</button>`
      : `
        <button class="btn btn-ghost" style="font-size:11.5px;padding:6px 11px"
                onclick="window.reabrirCompromisoUI('${cmp.key}')">Reabrir</button>`}
        <button class="btn btn-ghost" style="font-size:11.5px;padding:6px 11px;margin-left:auto;color:var(--red)"
                onclick="window.borrarCompromisoUI('${cmp.key}')">Borrar</button>
      </div>
    </div>`;
}

/** Pinta el modal completo. Se vuelve a llamar sola tras cada cambio,
 *  para no mantener dos estados de la misma lista. */
export function pintarCompromisos(clienteKey) {
  const cont = document.getElementById('modal-body');
  if (!cont) return;
  const c = (window.DB || {})[clienteKey];
  if (!c) return;

  const abiertos = abiertosDe(clienteKey);
  const historial = historialDe(clienteKey).filter(x => x.estado !== 'pendiente').slice(0, 6);

  cont.innerHTML = `
    <div class="modal-drag-handle"></div>
    <div class="modal-header">
      <div style="min-width:0">
        <div class="modal-title">Pendientes</div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px">${esc(c.nombre)}</div>
      </div>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="modal-scroll">

      <div style="display:flex;gap:6px;margin-bottom:14px">
        ${TIPOS.map((t, i) => `
          <button type="button" class="btn btn-ghost cmp-tipo-chip" data-tipo="${t.v}"
                  style="flex:1;font-size:12px;padding:8px 6px${i === 0 ? ';border-color:var(--brand);color:var(--brand)' : ''}"
                  onclick="window.cmpSetTipo('${t.v}')">${esc(t.l)}</button>`).join('')}
      </div>

      <div id="cmp-ayuda" style="font-size:11.5px;color:var(--muted);margin:-8px 0 12px">${esc(TIPOS[0].ayuda)}</div>

      <div style="display:flex;gap:8px;margin-bottom:10px">
        <div style="flex:1">
          <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:4px">Fecha</label>
          <input type="date" id="cmp-fecha" value="${hoyStr()}"
                 style="width:100%;padding:9px 10px;border:2px solid var(--line);border-radius:8px;
                        background:var(--card);color:var(--ink);font-size:13px;box-sizing:border-box">
        </div>
        <div style="flex:1">
          <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:4px">Hora (opcional)</label>
          <input type="time" id="cmp-hora"
                 style="width:100%;padding:9px 10px;border:2px solid var(--line);border-radius:8px;
                        background:var(--card);color:var(--ink);font-size:13px;box-sizing:border-box">
        </div>
      </div>

      <div id="cmp-monto-caja" style="margin-bottom:10px">
        <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:4px">Monto que prometió</label>
        <input type="text" inputmode="decimal" id="cmp-monto" placeholder="Ej. 500"
               style="width:100%;padding:9px 10px;border:2px solid var(--line);border-radius:8px;
                      background:var(--card);color:var(--ink);font-size:13px;box-sizing:border-box">
      </div>

      <div style="margin-bottom:14px">
        <label style="font-size:11px;color:var(--muted);display:block;margin-bottom:4px">Nota (opcional)</label>
        <textarea id="cmp-nota" rows="2" placeholder="Lo que haga falta recordar…"
                  style="width:100%;padding:9px 10px;border:2px solid var(--line);border-radius:8px;
                         background:var(--card);color:var(--ink);font-size:13px;resize:vertical;box-sizing:border-box"></textarea>
      </div>

      <button class="btn btn-primary" style="width:100%;justify-content:center" id="cmp-guardar"
              onclick="window.guardarCompromisoUI('${clienteKey}')">Guardar pendiente</button>

      <div style="margin-top:20px">
        <div style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:8px">
          Abiertos ${abiertos.length ? `(${abiertos.length})` : ''}
        </div>
        ${abiertos.length
          ? abiertos.map(_fila).join('')
          : '<div style="font-size:12.5px;color:var(--muted);padding:8px 0">Ninguno.</div>'}
      </div>

      ${historial.length ? `
      <div style="margin-top:16px">
        <div style="font-size:12px;color:var(--muted);font-weight:600;margin-bottom:8px">Cerrados</div>
        ${historial.map(_fila).join('')}
      </div>` : ''}

    </div>`;

  // El tipo se guarda fuera del DOM. Leerlo de una clase CSS sería
  // repetir el error del almacén-en-el-DOM que ya se corrigió una vez.
  window._cmpTipo = window._cmpTipo || 'pago';
  window.cmpSetTipo(window._cmpTipo, true);
}


// ═══════════════════════════════════════════════════════════════════════
// PANTALLA NATIVA DE PENDIENTES DEL CLIENTE (Compose)
// ═══════════════════════════════════════════════════════════════════════
// Sustituye al modal HTML de pintarCompromisos(). Ese se conserva
// intacto como respaldo: si Compose no levanta, el plugin rechaza la
// llamada y se abre el de siempre. Es la misma red de seguridad que
// tiene cada pantalla nativa del proyecto.
//
// `JS calcula, Kotlin presenta`: aquí se decide qué es un vencido, cómo
// se lee una fecha y cómo se escribe un monto. Kotlin solo pinta.

/** Un compromiso convertido a lo que pinta la pantalla nativa. Mismo
 *  criterio que _itemPanel: todo ya calculado y ya formateado. */
function _itemFicha(cmp) {
  const tipoObj = TIPOS.find(t => t.v === cmp.tipo) || TIPOS[0];
  const abierto = cmp.estado === 'pendiente';
  const vencido = estaVencido(cmp);
  let estadoTxt = '';
  if (abierto) estadoTxt = vencido ? 'Se pasó' : '';
  else if (cmp.estado === 'cumplido') estadoTxt = 'Cumplió';
  else if (cmp.estado === 'incumplido') estadoTxt = 'No cumplió';
  else estadoTxt = 'Venció';
  return {
    key: cmp.key,
    tipo: cmp.tipo,
    tipoTxt: tipoObj.l,
    cuandoTxt: fechaLegible(cmp.fecha, cmp.hora),
    montoTxt: cmp.monto ? money(cmp.monto) : '',
    nota: cmp.nota || '',
    estadoTxt,
    abierto,
    vencido,
    estadoCierre: cmp.tipo === 'pago' ? 'incumplido' : 'vencido',
  };
}

/** El payload completo de la pantalla, para un cliente. */
function _datosFicha(clienteKey) {
  const c = (window.DB || {})[clienteKey] || {};
  return JSON.stringify({
    clienteKey,
    nombre: c.nombre || 'Cliente',
    abiertos: abiertosDe(clienteKey).map(_itemFicha),
    cerrados: historialDe(clienteKey).filter(x => x.estado !== 'pendiente').slice(0, 10).map(_itemFicha),
  });
}

function _plugCampana() {
  const P = window.Capacitor && window.Capacitor.Plugins;
  return (P && P.Campana) || null;
}

/** Aviso nativo. El modal HTML usa alert(), pero con la pantalla nativa
 *  encima el WebView queda debajo y un alert() sería invisible: el fallo
 *  parecería que "no pasó nada". */
function _avisoFicha(texto) {
  const P = _plugCampana();
  if (P && P.avisar) P.avisar({ texto }).catch(() => {});
  else alert(texto);
}

/** Una acción tocada en la pantalla nativa. */
async function _fichaAccion(d) {
  const a = d && d.accion;
  if (a === 'guardar') {
    const key = await crearCompromiso({
      clienteKey: d.clienteKey, tipo: d.tipo, fecha: d.fecha,
      hora: d.hora, monto: d.monto, nota: d.nota,
    });
    if (!key) { _avisoFicha('No se pudo guardar. Revisa tu conexión.'); return; }
    if (window.vibrarExito) window.vibrarExito();
    // El timbre del aviso por WhatsApp, igual que al guardar desde el
    // modal HTML: los dos caminos tienen que comportarse igual.
    _tocarTimbre(d.fecha);
  } else if (a === 'cerrar') {
    if (!ESTADOS.includes(d.estado) || d.estado === 'pendiente') return;
    const ok = await cerrarCompromiso(d.key, d.estado);
    if (!ok) { _avisoFicha('No se pudo actualizar. Revisa tu conexión.'); return; }
    if (window.vibrarExito) window.vibrarExito();
  } else if (a === 'reabrir') {
    const ok = await reabrirCompromiso(d.key);
    if (!ok) { _avisoFicha('No se pudo reabrir. Revisa tu conexión.'); return; }
    if (window.vibrarExito) window.vibrarExito();
  } else if (a === 'borrar') {
    const ok = await borrarCompromiso(d.key);
    if (!ok) { _avisoFicha('No se pudo borrar.'); return; }
    _avisoFicha('Pendiente borrado.');
  }
  _refrescarFicha();
}

/** Vuelve a mandar el contenido a la pantalla nativa, si está abierta. */
function _refrescarFicha() {
  if (!window._cmpCliente) return;
  const P = _plugCampana();
  if (P && P.actualizarPendientesCliente) {
    P.actualizarPendientesCliente({ datosJson: _datosFicha(window._cmpCliente) }).catch(() => {});
  }
}

/**
 * El acuerdo incumplido más reciente de un cliente, listo para el prompt.
 *
 * Lo consume ia-mensajes.js. Va por window y no por import por el mismo
 * motivo que SITIO_FUNCIONES: ia-mensajes.js exige window.ref y
 * window.db en su nivel superior, y atar este módulo a esa cadena por
 * una consulta sería frágil.
 *
 * SOLO 'incumplido', nunca 'vencido'. La diferencia importa: incumplido
 * es un compromiso de PAGO que el gestor marcó a mano como no cumplido.
 * 'vencido' es una nota a la que se le pasó la fecha, y una nota no es
 * una promesa del cliente — reprocharle eso sería inventarle una falta.
 *
 * SOLO LOS ÚLTIMOS 30 DÍAS. Sacar un acuerdo de hace cuatro meses no
 * reconecta con nada: suena a expediente, que es justo el registro que
 * el bloque intenta evitar.
 */
window.acuerdoIncumplidoIA = function (clienteKey) {
  if (!clienteKey) return null;
  const lista = incumplidosDe(clienteKey);
  if (!lista.length) return null;

  const cmp = lista[0];   // incumplidosDe ya ordena del más reciente
  const [a, m, d] = String(cmp.fecha || '').split('-').map(Number);
  if (!a || !m || !d) return null;
  const cuando = new Date(a, m - 1, d);
  const dias = Math.floor((Date.now() - cuando.getTime()) / 864e5);
  if (dias < 0 || dias > 30) return null;

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  return {
    fechaTxt: `${DIAS[cuando.getDay()]} ${d} de ${MESES[m - 1]}`,
    montoTxt: cmp.monto ? money(cmp.monto) : '',
    // El número pelado, para que entre a las cifras autorizadas del
    // guardrail. Sin esto marcaría el monto del acuerdo como inventado.
    monto: cmp.monto || null,
  };
};

// ── Puentes al mundo global (el HTML llama por onclick) ───────────────

window.cmpSetTipo = function (tipo, soloPintar) {
  window._cmpTipo = (tipo === 'nota') ? 'nota' : 'pago';
  const t = TIPOS.find(x => x.v === window._cmpTipo) || TIPOS[0];
  document.querySelectorAll('.cmp-tipo-chip').forEach(b => {
    const activo = b.dataset.tipo === window._cmpTipo;
    b.style.borderColor = activo ? 'var(--brand)' : 'var(--line)';
    b.style.color = activo ? 'var(--brand)' : '';
  });
  const caja = document.getElementById('cmp-monto-caja');
  if (caja) caja.style.display = (window._cmpTipo === 'pago') ? '' : 'none';
  const ayuda = document.getElementById('cmp-ayuda');
  if (ayuda) ayuda.textContent = t.ayuda;
  if (!soloPintar) { /* nada más: el redibujado completo solo ocurre al guardar */ }
};

window.abrirCompromisosCliente = function (clienteKey) {
  if (!clienteKey || !(window.DB || {})[clienteKey]) return;
  window._cmpCliente = clienteKey;
  window._cmpTipo = 'pago';

  // Primero la pantalla nativa. Si el plugin no existe (versión web) o
  // rechaza (Compose no levantó), cae al modal HTML de siempre — que se
  // conserva completo justamente para esto.
  const P = _plugCampana();
  if (P && P.abrirPendientesCliente) {
    P.abrirPendientesCliente({ datosJson: _datosFicha(clienteKey) })
      .catch(() => _abrirCompromisosHtml(clienteKey));
    return;
  }
  _abrirCompromisosHtml(clienteKey);
};

/**
 * v419: la ficha ya abrió los pendientes desde Kotlin (PendientesDirectos,
 * botón «Pendientes»). No se vuelven a abrir: solo se apunta qué cliente
 * está en pantalla y se manda lo de JS, para que el espejo compare y los
 * repintados de siempre (_refrescarFicha) sigan llegando.
 */
window.pendientesYaAbiertos = function (clienteKey) {
  if (!clienteKey || !(window.DB || {})[clienteKey]) return;
  window._cmpCliente = clienteKey;
  window._cmpTipo = 'pago';
  _refrescarFicha();
};

function _abrirCompromisosHtml(clienteKey) {
  const ov = document.getElementById('modal-overlay');
  if (ov) ov.classList.remove('hidden');
  pintarCompromisos(clienteKey);
  const NS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeSheet;
  if (NS && NS.traerAlFrente) NS.traerAlFrente().catch(() => {});
}

window.guardarCompromisoUI = async function (clienteKey) {
  const g = (id) => { const e = document.getElementById(id); return e ? e.value : ''; };
  const btn = document.getElementById('cmp-guardar');
  const fecha = g('cmp-fecha');
  if (!fecha) { alert('Falta la fecha.'); return; }

  if (btn) { btn.disabled = true; btn.textContent = 'Guardando…'; }
  const key = await crearCompromiso({
    clienteKey, tipo: window._cmpTipo || 'pago',
    fecha, hora: g('cmp-hora'), monto: g('cmp-monto'), nota: g('cmp-nota'),
  });
  if (btn) { btn.disabled = false; btn.textContent = 'Guardar pendiente'; }

  if (!key) { alert('No se pudo guardar. Revisa tu conexión.'); return; }
  if (window.vibrarExito) window.vibrarExito();
  // El aviso inmediato va DESPUÉS de confirmar que se guardó: si el
  // guardado falló no hay nada que avisar. Y no se espera su resultado
  // —el repintado de abajo no debe quedarse esperando a la red.
  _tocarTimbre(fecha);
  // El listener de Firebase repinta solo; esto es para que se vea al
  // instante aunque la red tarde en devolver el eco.
  pintarCompromisos(clienteKey);
};

window.cerrarCompromisoUI = async function (key, estado) {
  const ok = await cerrarCompromiso(key, estado);
  if (!ok) { alert('No se pudo actualizar.'); return; }
  if (window.vibrarExito) window.vibrarExito();
  if (window._cmpCliente) pintarCompromisos(window._cmpCliente);
};

window.reabrirCompromisoUI = async function (key) {
  const ok = await reabrirCompromiso(key);
  if (!ok) { alert('No se pudo reabrir.'); return; }
  if (window.vibrarExito) window.vibrarExito();
  if (window._cmpCliente) pintarCompromisos(window._cmpCliente);
  else pintarPanelDia();
};

window.borrarCompromisoUI = async function (key) {
  if (!(await window._confirmar('¿Borrar este pendiente? No se puede deshacer.'))) return;
  const ok = await borrarCompromiso(key);
  if (!ok) { alert('No se pudo borrar.'); return; }
  if (window._cmpCliente) pintarCompromisos(window._cmpCliente);
  else pintarPanelDia();
};

// ═══════════════════════════════════════════════════════════════════════
// LA CAMPANA — el conteo que ve el gestor desde cualquier pantalla
// ═══════════════════════════════════════════════════════════════════════
// El número lo calcula JS y lo dibuja Kotlin. La regla de qué cuenta como
// "pendiente de hoy" vive aquí y no en el plugin a propósito: incluye los
// que se pasaron de fecha, excluye los cerrados, y en el paso 5 entrará
// el cierre automático de la noche. Si esa lógica viviera en Kotlin,
// cambiarla costaría un APK.

/** Un pendiente convertido al ItemJson que pinta el panel nativo en
 *  Compose (paso 4). TODO ya calculado y ya formateado aquí: Kotlin no
 *  formatea dinero, no arma fechas legibles, no decide colores de
 *  estado — `JS calcula, Kotlin presenta`. El contrato completo está
 *  en la cabecera de CampanaPlugin.kt. */
function _itemPanel(cmp) {
  const c = (window.DB || {})[cmp.clienteKey] || {};
  const tipoObj = TIPOS.find(t => t.v === cmp.tipo) || TIPOS[0];
  const abierto = cmp.estado === 'pendiente';
  const vencido = estaVencido(cmp);
  let estadoTxt = '';
  if (abierto) estadoTxt = vencido ? 'Se pasó' : '';
  else if (cmp.estado === 'cumplido') estadoTxt = 'Cumplió';
  else if (cmp.estado === 'incumplido') estadoTxt = 'No cumplió';
  else estadoTxt = 'Venció';
  // OJO (v418, sin corregir; PendientesContrato.kt lo copia igual): un
  // compromiso con un campo propio `key` lo TAPA, porque el spread de
  // `{ key: k, ...t[k] }` va después; sus botones escriben entonces en
  // compromisos/<esa key> y no en el suyo.
  return {
    key: cmp.key,
    clienteKey: cmp.clienteKey,
    tipo: cmp.tipo,
    nombre: c.nombre || 'Cliente',
    tipoTxt: tipoObj.l,
    cuandoTxt: fechaLegible(cmp.fecha, cmp.hora),
    montoTxt: cmp.monto ? money(cmp.monto) : '',
    nota: cmp.nota || '',
    telefono: String(c.telefono || ''),
    diaPagoTxt: c.diaPago ? ('Su día de pago: ' + c.diaPago) : '',
    vencido,
    abierto,
    estadoTxt,
    // Qué estado manda "No cumplió". Se decide AQUÍ y Kotlin solo lo
    // devuelve: la regla de que la nota no reprocha nada ('vencido' en
    // vez de 'incumplido') es de negocio, no de presentación.
    estadoCierre: cmp.tipo === 'pago' ? 'incumplido' : 'vencido',
  };
}

// ── Pendientes nativos (v418) ──────────────────────────────────────
// Kotlin (PendientesContrato.kt) arma la campana, el panel del día y los
// pendientes de un cliente con los compromisos y la cartera que lee el
// SDK nativo, y compara cada setPendientes / abrirPendientesCliente /
// actualizarPendientesCliente de aquí con lo suyo (EspejoPendientes).
// Con su compuerta abierta pinta él y resuelve las acciones; JS sigue
// mandando lo suyo, que se compara y no se repinta encima si es igual.
//
//   · datosListos: si lo que manda setPendientes ya sale de datos de
//     verdad. Antes del primer onValue de /compromisos, o sin cartera en
//     memoria, JS pinta cero o «Cliente», y Kotlin no debe tomarlo por
//     una diferencia.
//   · 'pendientesPideDatos': Kotlin vio una diferencia que no se fue a
//     los 3 s y pide que JS vuelva a mandar lo suyo UNA vez antes de
//     contarla (JS no repinta al cambiar la cartera, solo al cambiar
//     /compromisos).
//   · Los avisos por compromiso: JS le pregunta a Kotlin (Campana.
//     configurarAvisos, que de paso le pasa el interruptor) ANTES de
//     programar. Si Kotlin los tiene, JS solo cancela los suyos; si no
//     contesta en 1 s, JS programa como siempre. 'avisosCompromisosTomados'
//     es Kotlin tomándolos con sus primeros datos: JS cancela los suyos.
let _cmpRecibidos = false;

function _datosListos() {
  return _cmpRecibidos && Object.keys(window.DB || {}).length > 0;
}

/** ¿Tiene Kotlin AHORA los avisos de compromisos? Nunca lanza ni espera más de 1 s. */
function _avisosEnKotlin(encendido) {
  return new Promise(resolve => {
    let hecho = false;
    const fin = (v, motivo) => {
      if (hecho) return;
      hecho = true;
      clearTimeout(reloj);
      window.__avisosCmpUltimo = { quien: v ? 'kotlin' : 'js', motivo: motivo || '', ms: Date.now() };
      resolve(v);
    };
    const reloj = setTimeout(() => fin(false, 'el puente no contestó en 1 s'), 1000);
    Promise.resolve()
      .then(() => {
        const P = _plugCampana();
        if (!P || typeof P.configurarAvisos !== 'function') return { activo: false, motivo: 'este APK no trae los avisos nativos de compromisos' };
        return P.configurarAvisos({ encendido: !!encendido });
      })
      .then(r => fin(!!(r && r.activo), (r && r.motivo) || ''),
            e => fin(false, 'el puente falló: ' + ((e && e.message) || e)));
  });
}

/** Cancela los avisos de compromisos que programó JS (ids desde 10000). */
async function _cancelarAvisosPropios() {
  const LN = _plugNotif();
  if (!LN || !LN.getPending) return;
  const p = await LN.getPending();
  const mios = ((p && p.notifications) || []).filter(n => Number(n.id) >= 10000);
  if (mios.length) await LN.cancel({ notifications: mios.map(n => ({ id: n.id })) });
}
// ── fin de los pendientes nativos ──

/** Empuja el conteo a la campana nativa y el contenido completo al
 *  panel en Compose. Si no hay plugin (versión web), no hace nada y
 *  tampoco estorba. Un APK anterior al paso 4 ignora panelJson sin
 *  quejarse; un APK nuevo con un JS viejo pinta el panel vacío y el
 *  respaldo HTML sigue ahí — las dos mitades pueden desfasarse una
 *  versión sin romperse. */
export function refrescarCampana() {
  const abiertos = pendientesDeHoy();
  const n = abiertos.length;
  window._CMP_PENDIENTES_HOY = n;
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Campana;
  if (P && P.setPendientes) {
    let panelJson = '';
    try {
      panelJson = JSON.stringify({
        n,
        abiertos: abiertos.map(_itemPanel),
        resueltos: resueltosDeHoy().map(_itemPanel),
      });
    } catch (e) { console.warn('[campana] no se pudo armar el panel:', e); }
    P.setPendientes({ n, panelJson, datosListos: _datosListos() }).catch(e => console.warn('[campana] setPendientes:', e));
  }
  return n;
}

/** Aviso nativo (Toast). Existe porque cuando el panel en Compose está
 *  abierto, el WebView queda debajo: un alert() aquí sería invisible y
 *  el fallo parecería que "no pasó nada". */
function _avisoNativo(texto) {
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Campana;
  if (P && P.avisar) P.avisar({ texto }).catch(() => {});
  else alert(texto);
}

/** Una acción tocada en el panel nativo. Kotlin ya hizo el movimiento
 *  optimista en su lista; aquí ocurre el trabajo real. Si Firebase
 *  falla, refrescarCampana() reenvía el payload sin el cambio — el
 *  renglón regresa solo a su lugar — y el Toast explica por qué. */
async function _panelAccion(d) {
  const accion = d && d.accion;
  if (accion === 'cerrar') {
    if (!ESTADOS.includes(d.estado) || d.estado === 'pendiente') return;
    const ok = await cerrarCompromiso(d.key, d.estado);
    if (!ok) { _avisoNativo('No se pudo guardar el cambio. Revisa tu conexión.'); refrescarCampana(); return; }
    if (window.vibrarExito) window.vibrarExito();
  } else if (accion === 'reabrir') {
    const ok = await reabrirCompromiso(d.key);
    if (!ok) { _avisoNativo('No se pudo reabrir. Revisa tu conexión.'); refrescarCampana(); return; }
    if (window.vibrarExito) window.vibrarExito();
  } else if (accion === 'escribir') {
    // El mismo camino que el botón Mensaje de la ficha: fija el
    // cliente activo y abre la pantalla Mensaje con todo cargado.
    if (window.openWaModal) window.openWaModal(d.clienteKey);
  } else if (accion === 'ficha') {
    // El mismo camino que verFichaCliente en Hoy y Cartera.
    if (window.openModal) window.openModal(d.clienteKey);
  }
}

/** Abre la lista del día EN EL WEBVIEW. Desde el paso 4 el camino
 *  normal es el panel nativo en Compose (PanelPendientesSheet), que
 *  Kotlin abre solo al tocar la campana; esto queda como el respaldo
 *  que toda pantalla nativa del proyecto conserva: si el panel nativo
 *  no puede abrirse, el plugin emite "campanaTocada" y se llega aquí. */
export function abrirPanelCampana() {
  const ov = document.getElementById('modal-overlay');
  if (ov) ov.classList.remove('hidden');
  window._cmpCliente = null;
  pintarPanelDia();
  const NS = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.NativeSheet;
  if (NS && NS.traerAlFrente) NS.traerAlFrente().catch(() => {});
}

function pintarPanelDia() {
  const cont = document.getElementById('modal-body');
  if (!cont) return;
  const lista = pendientesDeHoy();
  const DB = window.DB || {};

  const filas = lista.map(cmp => {
    const c = DB[cmp.clienteKey] || {};
    const tipoObj = TIPOS.find(t => t.v === cmp.tipo) || TIPOS[0];
    const tarde = estaVencido(cmp);
    return `
      <div style="padding:11px 12px;border:1px solid ${tarde ? 'var(--red)' : 'var(--line)'};
                  border-radius:10px;margin-bottom:8px">
        <!-- El nombre va SOLO en su renglón. Con el tipo y el monto en la
             misma línea, un nombre largo (los hay de cuatro palabras)
             empujaba la etiqueta a un renglón propio alineado a la
             derecha, y se leía como si fuera otra cosa. -->
        <div style="font-size:13.5px;font-weight:700;line-height:1.25">${esc(c.nombre || 'Cliente')}</div>
        <div style="display:flex;align-items:baseline;gap:8px;margin-top:2px">
          <span style="font-size:11px;color:${tipoObj.color}">${esc(tipoObj.l)}</span>
          ${cmp.monto ? `<span style="font-family:'DM Mono',monospace;font-size:13px">${money(cmp.monto)}</span>` : ''}
        </div>
        <div style="font-size:12px;color:${tarde ? 'var(--red)' : 'var(--ink2)'};margin-top:3px">
          ${esc(fechaLegible(cmp.fecha, cmp.hora))}${c.diaPago ? ` · paga en ${esc(c.diaPago)}` : ''}
        </div>
        ${cmp.nota ? `<div style="font-size:12px;color:var(--muted);margin-top:5px">${esc(cmp.nota)}</div>` : ''}
        <!-- Sin margin-left:auto en el último: empujaba "Ver ficha" al
             extremo y, cuando los cuatro no cabían, lo dejaba huérfano en
             un renglón para él solo. Ahora fluyen todos igual. -->
        <div style="display:flex;gap:6px;margin-top:9px;flex-wrap:wrap">
          <button class="btn btn-success" style="font-size:11.5px;padding:6px 11px"
                  onclick="window.cerrarDesdePanel('${cmp.key}','cumplido')">Cumplió</button>
          <button class="btn btn-ghost" style="font-size:11.5px;padding:6px 11px"
                  onclick="window.cerrarDesdePanel('${cmp.key}','${cmp.tipo === 'pago' ? 'incumplido' : 'vencido'}')">No cumplió</button>
          ${c.telefono ? `<a class="btn btn-call" style="font-size:11.5px;padding:6px 11px" href="tel:${esc(c.telefono)}">Llamar</a>` : ''}
          <button class="btn btn-ghost" style="font-size:11.5px;padding:6px 11px"
                  onclick="window.verFichaDesdePanel('${cmp.clienteKey}')">Ver ficha</button>
        </div>
      </div>`;
  }).join('');

  cont.innerHTML = `
    <div class="modal-drag-handle"></div>
    <div class="modal-header">
      <div style="min-width:0">
        <div class="modal-title">Pendientes de hoy</div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px">${lista.length} sin resolver</div>
      </div>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="modal-scroll">
      ${filas || '<div style="font-size:13px;color:var(--muted);padding:18px 0;text-align:center">Nada pendiente hoy.</div>'}
    </div>`;
}

window.cerrarDesdePanel = async function (key, estado) {
  const ok = await cerrarCompromiso(key, estado);
  if (!ok) { alert('No se pudo actualizar.'); return; }
  if (window.vibrarExito) window.vibrarExito();
  pintarPanelDia();
};

window.verFichaDesdePanel = function (clienteKey) {
  if (window.closeModal) window.closeModal();
  if (window.openModal) window.openModal(clienteKey);
};

// ═══════════════════════════════════════════════════════════════════════
// AVISOS — la notificación que llega el día que toca (paso 5)
// ═══════════════════════════════════════════════════════════════════════
//
// POR QUÉ NO WORKMANAGER, CONTRA LO QUE DECÍA LA ESPECIFICACIÓN
// El plan original eligió WorkManager con este argumento: que el plugin
// de Capacitor pierde las notificaciones al reiniciar el teléfono, así
// que apagarlo el martes borraría el aviso del jueves.
//
// Ese argumento era falso. Capacitor incluye desde hace años un
// LocalNotificationRestoreReceiver que escucha BOOT_COMPLETED y restaura
// lo programado; el proyecto usa la versión 6, muy posterior. Construir
// un pipeline propio en Kotlin habría sido reinventar algo ya resuelto,
// y en el ÚNICO tipo de archivo que no se puede verificar antes de
// entregar. Esto vive en JS, donde sí se prueba.
//
// SOBRE EL RELOJ
// allowWhileIdle:true para que el aviso salga aunque Android esté en
// Doze. NO se declara SCHEDULE_EXACT_ALARM: desde Android 12 el usuario
// puede revocarlo desde ajustes del sistema y, al hacerlo, Android
// BORRA todas las notificaciones exactas programadas. Para "verifica si
// entró el pago" no hace falta precisión al minuto, y no vale quedar a
// un toque ajeno de perder todos los avisos. Puede llegar a las 8:05 en
// vez de las 8:00; da igual.
//
// AQUÍ SÍ VAN NOMBRES Y MONTOS, al revés que en el aviso de WhatsApp.
// La diferencia no es de criterio sino de por dónde viaja el dato: esta
// notificación se construye y se muestra DENTRO de tu teléfono, sin
// pasar por el servidor de nadie. El aviso de CallMeBot viaja como
// parámetro de URL por infraestructura ajena, y por eso ese no los
// lleva. Mismo cuidado, distinto punto de aplicación.

/** El interruptor vive en Ajustes → Avisos, apagado por defecto, igual
 *  que los otros dos. Nada se programa sin que el gestor lo encienda. */
const AVISO_CLAVE = 'compromisos';

/** Agrupa los avisos bajo un mismo bloque en la bandeja de Android. */
const AVISO_GRUPO = 'convau-pendientes';

/** ID numérico estable a partir de la push key de Firebase.
 *
 *  Tiene que ser el MISMO número cada vez que se calcula, porque es lo
 *  único con lo que se puede cancelar un aviso ya programado. Y arranca
 *  en 10000 para no chocar nunca con los avisos 9001 y 9002 que ya
 *  existen: cancelarlos por accidente apagaría el resumen de mañana sin
 *  que nadie se enterara. */
function _idAviso(key) {
  const s = String(key || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return 10000 + Math.abs(h % 2000000000);
}

function _plugNotif() {
  const P = window.Capacitor && window.Capacitor.Plugins;
  return (P && P.LocalNotifications) || null;
}

/** El instante exacto del aviso. Sin hora, a las 8:00, simplemente
 *  porque es cuando empieza el día de trabajo.
 *
 *  NO hay aquí ninguna restricción de horario, y conviene decirlo
 *  porque una versión anterior de este comentario invocaba la ventana
 *  8:00–21:00 de CONDUSEF. Esa regla es para CONTACTAR AL DEUDOR. Un
 *  aviso que el gestor se manda a sí mismo no es gestión de cobranza:
 *  puede ponerse a la hora que quiera, incluidas las 6 de la mañana o
 *  las 11 de la noche.
 *
 *  Se arma con el
 *  constructor de fecha local y no parseando la cadena ISO: 'new
 *  Date("2026-08-12")' se interpreta como UTC y en México cae el día
 *  anterior, el mismo hoyo que prohíbe la cabecera de este archivo. */
function _cuandoAvisar(cmp) {
  const [a, m, d] = String(cmp.fecha || '').split('-').map(Number);
  if (!a || !m || !d) return null;
  const [hh, mm] = String(cmp.hora || '08:00').split(':').map(Number);
  return new Date(a, m - 1, d, isFinite(hh) ? hh : 8, isFinite(mm) ? mm : 0, 0, 0);
}

/** El texto de la notificación. Formateado aquí, como todo lo demás. */
function _textoAviso(cmp) {
  const c = (window.DB || {})[cmp.clienteKey] || {};
  const nombre = c.nombre || 'Cliente';
  // v421: un monto que no es número (p. ej. "1,050") ya no deja
  // «Se comprometió a pagar hoy · . Verifica si entró.»: sin cifra que
  // enseñar, el aviso va sin el « · ».
  if (cmp.tipo === 'pago') {
    const mt = cmp.monto ? money(cmp.monto) : '';
    const m = mt ? ' · ' + mt : '';
    return { title: nombre, body: `Se comprometió a pagar hoy${m}. Verifica si entró.` };
  }
  return { title: nombre, body: cmp.nota || 'Tienes una nota para hoy.' };
}

/**
 * Reprograma TODOS los avisos desde cero.
 *
 * Se llama en cada cambio del nodo /compromisos, así que se ejecuta
 * seguido. Es a propósito: al no llevar estado propio, no puede
 * desincronizarse. Lo que hay programado en Android se compara contra lo
 * que dice Firebase y se corrige la diferencia — se cancela lo que
 * sobra, se agrega lo que falta, y lo que ya está se deja en paz.
 *
 * Esa comparación es también lo que cura el reinicio del teléfono y
 * cualquier aviso perdido: la primera vez que abras la app después,
 * todo vuelve a quedar en su sitio sin que nadie tenga que notarlo.
 */
export async function reprogramarAvisos() {
  const LN = _plugNotif();
  if (!LN || !LN.getPending) return;

  // ── Espejo nativo de los avisos de compromisos (v418) ──────────────
  // Kotlin (PendientesContrato.avisos) arma con SUS compromisos y SU
  // cartera los mismos avisos que abajo van a debenExistir y los compara
  // SIN USARLOS (Ajustes → Permisos, «Avisos de compromisos»). Repite a
  // propósito el cálculo de abajo sin tocarlo: espejo-pendientes.mjs
  // comprueba que da lo que de verdad se programa y que sin este bloque
  // la conducta es idéntica. Va aunque el aviso esté apagado (se compara
  // el cálculo, no el teléfono), pero solo con datos de verdad: sin la
  // cartera en memoria los nombres serían «Cliente» y la diferencia,
  // falsa. Sin await y en su propio try: nunca retrasa ni tumba nada.
  try {
    if (window._espejoNativo && _datosListos()) {
      const ahoraE = Date.now();
      const avisosE = {};
      for (const cmp of pendientesDeHoy().concat(_futuros())) {
        const atE = _cuandoAvisar(cmp);
        if (!atE || atE.getTime() <= ahoraE) continue;
        const tE = _textoAviso(cmp);
        avisosE[_idAviso(cmp.key)] = { id: _idAviso(cmp.key), title: tE.title, body: tE.body, at: atE.getTime(), cmpKey: cmp.key };
      }
      window._espejoNativo('avisosCompromisos', { ahoraMs: ahoraE }, avisosE);
    }
  } catch (e) { window._traza && window._traza('avisos/espejoCompromisos', e); }
  // ── fin del espejo ──

  try {
    const pendientes = await LN.getPending();
    const yaEnAndroid = (pendientes && pendientes.notifications) || [];
    // Solo se tocan los ID propios: 9001 y 9002 son de otro dueño.
    const mios = yaEnAndroid.filter(n => Number(n.id) >= 10000);

    const encendido = window.avisoActivo && window.avisoActivo(AVISO_CLAVE);
    // Si Kotlin los tiene AHORA (AvisosCompromisos), JS solo cancela lo suyo y sale.   // ← pendientes nativos (v418)
    if (await _avisosEnKotlin(encendido)) {   // ← pendientes nativos (v418)
      if (mios.length) await LN.cancel({ notifications: mios.map(n => ({ id: n.id })) });   // ← pendientes nativos (v418)
      return;   // ← pendientes nativos (v418)
    }   // ← pendientes nativos (v418)
    const permiso = encendido && window.__permisoNotifConcedido
      ? await window.__permisoNotifConcedido() : false;

    // Apagado o sin permiso: se limpia todo lo propio y se sale. Que el
    // interruptor esté en "no" tiene que significar silencio de verdad,
    // incluso para lo que ya estaba programado de antes.
    if (!encendido || !permiso) {
      if (mios.length) await LN.cancel({ notifications: mios.map(n => ({ id: n.id })) });
      return;
    }

    const ahora = Date.now();
    // OJO (v418, sin corregir): una fecha que Date no alcanza (año
    // 300000) da una fecha INVÁLIDA y `NaN <= ahora` es false: llega a
    // LocalNotifications sin hora. Y lo que ya estaba programado no se
    // vuelve a programar aunque cambie su texto (el nombre del cliente):
    // solo se compara el id.
    const debenExistir = new Map();
    for (const cmp of pendientesDeHoy().concat(_futuros())) {
      const at = _cuandoAvisar(cmp);
      // Lo que ya pasó no se programa: Android lo dispararía de
      // inmediato y el gestor recibiría un aviso de ayer al abrir.
      if (!at || at.getTime() <= ahora) continue;
      const t = _textoAviso(cmp);
      debenExistir.set(_idAviso(cmp.key), {
        id: _idAviso(cmp.key),
        title: t.title,
        body: t.body,
        group: AVISO_GRUPO,
        extra: { cmpKey: cmp.key },
        schedule: { at, allowWhileIdle: true },
      });
    }

    const sobran = mios.filter(n => !debenExistir.has(Number(n.id)));
    if (sobran.length) await LN.cancel({ notifications: sobran.map(n => ({ id: n.id })) });

    const yaHay = new Set(mios.map(n => Number(n.id)));
    const faltan = [...debenExistir.values()].filter(n => !yaHay.has(n.id));
    if (faltan.length) await LN.schedule({ notifications: faltan });
  } catch (e) {
    // Un fallo aquí no puede tumbar nada: la app cobra igual sin avisos.
    console.warn('[avisos] no se pudieron reprogramar:', e);
  }
}

/** Los pendientes de días FUTUROS. pendientesDeHoy() trae los de hoy y
 *  los que se pasaron; para programar hace falta también lo que viene. */
function _futuros() {
  const t = todos();
  const hoy = hoyStr();
  return Object.keys(t)
    .filter(k => t[k] && t[k].estado === 'pendiente' && String(t[k].fecha || '') > hoy)
    .map(k => ({ key: k, ...t[k] }));
}

// Lo llama el interruptor de Ajustes al encender o apagar.
window.reprogramarAvisosCompromisos = function () {
  reprogramarAvisos().catch(() => {});
};

/** Tocar la notificación abre el panel EN EL DETALLE de ese pendiente —
 *  el mismo destino que tocarlo desde la lista. Si el panel nativo no
 *  puede abrirse, se cae al modal HTML de siempre. */
(function engancharToqueAviso(intento) {
  intento = intento || 0;
  const LN = _plugNotif();
  if (LN && LN.addListener) {
    LN.addListener('localNotificationActionPerformed', (ev) => {
      const key = ev && ev.notification && ev.notification.extra && ev.notification.extra.cmpKey;
      if (!key) return;
      const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Campana;
      if (P && P.abrirPanel) P.abrirPanel({ key }).catch(() => abrirPanelCampana());
      else abrirPanelCampana();
    });
    return;
  }
  // Mismo reintento que la campana y por el mismo motivo: los módulos ES
  // se evalúan antes de que Capacitor haya inyectado sus plugins, y un
  // enganche que falle ahí queda muerto para siempre.
  if (intento < 15) setTimeout(() => engancharToqueAviso(intento + 1), 400);
})();

// ── EL TIMBRE ────────────────────────────────────────────────────────
// Una función programada de Netlify es un RELOJ, no un timbre: no puede
// enterarse de que acabas de guardar algo, solo despierta cada cuarto de
// hora y mira si hay novedad. Esperar hasta quince minutos con la app en
// la mano se siente roto aunque técnicamente funcione.
//
// Esto toca el timbre: al guardar un compromiso CON FECHA DE HOY, el
// teléfono llama a la función y el WhatsApp llega en segundos.
//
// EL RELOJ SE QUEDA IGUAL, porque hay tres casos que el timbre no
// alcanza:
//   · Un compromiso creado el lunes PARA EL MIÉRCOLES. Ese miércoles a
//     las 00:00 pasa a ser "de hoy" y no hay nadie despierto para
//     avisar.
//   · Guardado sin señal: la llamada falla, pero el compromiso ya está
//     en Firebase y el reloj lo recoge después.
//   · Cada gestor guarda desde su propio teléfono.
//
// LOS DOS NO SE ESTORBAN, y para eso sirve avisadoWa: el que llegue
// primero manda el aviso y lo marca; el otro se encuentra con que ya no
// hay nada que hacer. Es la misma memoria que evita que llegue
// repetido, aplicada a dos disparadores en vez de a uno.
//
// SIN SECRETOS NUEVOS EN EL APK. Este endpoint no recibe datos ni los
// devuelve: mira Firebase y manda solo si hay algo sin avisar. Llamarlo
// de más no hace nada, así que no necesita token — es menos abusable
// que el proxy de Gemini, que ya está abierto por el mismo motivo.
async function _tocarTimbre(fecha) {
  // Solo lo de hoy. Un compromiso para el viernes no tiene nada que
  // mandar hoy, y llamar sería gastar una invocación para nada.
  if (String(fecha || '') !== hoyStr()) return;
  try {
    // Sin await sobre el resultado ni reintento: si falla, el reloj lo
    // recoge en su siguiente pase. Guardar el compromiso NUNCA debe
    // depender de que el aviso salga.
    // Del window, no de un import — ver la nota en ia-mensajes.js.
    const base = window.SITIO_FUNCIONES;
    if (!base) return;
    await fetch(`${base}/aviso-ahora`, { method: 'POST' });
  } catch (e) {
    console.warn('[avisos] el aviso inmediato no salió; el cron lo recogerá:', e);
  }
}

// Repintado automático cuando Firebase avisa de un cambio — por ejemplo
// si el pendiente se cerró desde otro lado. Aquí también se refresca la
// campana: es el único punto por el que pasan TODOS los cambios del
// nodo, vengan de este teléfono o de otro.
// v421: una fecha que no es texto ya no hace lanzar a fechaLegible, que
// era lo que tumbaba _refrescarFicha() y se saltaba reprogramarAvisos().
// OJO (v418, sin corregir): window._cmpCliente no se limpia al cerrar la
// pantalla de pendientes: se sigue mandando la de ese cliente en cada cambio.
window.__compromisosCambiaron = function () {
  _cmpRecibidos = true;   // ← pendientes nativos (v418)
  refrescarCampana();
  _refrescarFicha();
  // Los avisos se recalculan aquí y no en cada crear/cerrar/borrar por
  // separado: este es el único punto por el que pasan TODOS los cambios
  // del nodo, vengan de este teléfono o de otro. Un compromiso cerrado
  // desde la ficha de García tiene que cancelar su aviso igual que uno
  // cerrado desde el panel.
  reprogramarAvisos().catch(() => {});
  const ov = document.getElementById('modal-overlay');
  const abierto = ov && !ov.classList.contains('hidden');
  if (!abierto) return;
  if (window._cmpCliente) pintarCompromisos(window._cmpCliente);
  else pintarPanelDia();
};

// El plugin avisa cuando el gestor toca la campana.
//
// CON REINTENTO, y no un enganche único al cargar el módulo. Los módulos
// ES se evalúan muy temprano y Capacitor puede no haber inyectado
// todavía window.Capacitor.Plugins. Un enganche que falle ahí queda
// muerto para siempre y la campana no responde al tacto — exactamente el
// mismo fallo que tuvo el listener de Firebase en v143, donde arrancaba
// antes de la sesión y nadie se enteraba.
//
// Se intenta cada 400 ms hasta 15 veces (6 segundos). Si al cabo de eso
// no apareció, es que no hay plugin: versión web, y no hay campana que
// enganchar.
(function engancharCampana(intento) {
  intento = intento || 0;
  const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Campana;
  if (P && P.addListener) {
    // campanaTocada llega SOLO si el panel nativo no pudo abrirse: es
    // la señal de caer al respaldo HTML.
    P.addListener('campanaTocada', () => abrirPanelCampana());
    // Las acciones del panel nativo en Compose (paso 4).
    P.addListener('panelAccion', d => { _panelAccion(d).catch(e => console.warn('[campana] panelAccion:', e)); });
    // Las acciones de la pantalla de pendientes del cliente.
    P.addListener('fichaAccion', d => { _fichaAccion(d).catch(e => console.warn('[campana] fichaAccion:', e)); });
    // Compose no levantó: el modal HTML toma el relevo.
    P.addListener('fichaPendientesFallo', () => {
      if (window._cmpCliente) _abrirCompromisosHtml(window._cmpCliente);
    });
    // ── Pendientes nativos (v418): lo que Kotlin le pide a JS ──────────
    // Que vuelva a mandar lo suyo: el espejo vio una diferencia que no se
    // fue sola (ver la cabecera de los pendientes nativos, arriba).
    P.addListener('pendientesPideDatos', () => {
      refrescarCampana();
      try { _refrescarFicha(); } catch (e) { console.warn('[campana] pendientesPideDatos:', e); }
    });
    // Kotlin tomó los avisos de compromisos: se cancelan los de JS.
    P.addListener('avisosCompromisosTomados', () => {
      window.__avisosCmpUltimo = { quien: 'kotlin', motivo: 'Kotlin los tomó al leer compromisos y cartera', ms: Date.now() };
      _cancelarAvisosPropios().catch(e => console.warn('[avisos] no se pudieron cancelar los de JS:', e));
    });
    // ── fin de los pendientes nativos ──
    // Al enganchar se empuja el conteo vigente: si el espejo ya se llenó
    // antes de que el plugin estuviera listo, la campana nacería en cero.
    refrescarCampana();
    return;
  }
  if (intento < 15) setTimeout(() => engancharCampana(intento + 1), 400);
})();
