// ═══════════════════════════════════════════════════════════════════════════
// fotos-cliente.js — Fotografía de persona y de domicilio
// Conv·AU · Controla Mx
//
// DÓNDE SE GUARDAN Y POR QUÉ:
// En un nodo aparte de Firebase, `fotosClientes/{idCliente}`, NO dentro del
// registro del cliente. El motivo es concreto: onValue(CREF) mantiene la lista
// completa de clientes sincronizada en vivo en los dos teléfonos. Si las fotos
// vivieran ahí, cada arranque de la app bajaría todas las fotos de toda la
// cartera. En nodo aparte solo se descarga la del cliente que abres.
//
// En el registro del cliente solo quedan dos banderas booleanas (fotoPersona,
// fotoDomicilio) para poder saber si hay foto sin bajarla.
//
// NOTA:
// Este módulo no pide ni registra consentimiento. La autorización del cliente
// para ser fotografiado se gestiona fuera de la app.
//
// COMPRESIÓN:
// Nada se sube tal como sale de la cámara (3–8 MB). Se redimensiona y se
// recomprime a JPEG antes de tocar la red. Resultado típico: 30–90 KB.
//
// BUILD: f1.0
// ═══════════════════════════════════════════════════════════════════════════

export const BUILD_FOTOS = 'f1.2';

const MAX_LADO   = { persona: 640, domicilio: 900 };
const CALIDAD    = 0.62;
const LIMITE_KB  = 400;   // si tras comprimir sigue arriba de esto, se rechaza

// Miniatura para las tarjetas del listado. Va a un nodo aparte (`fotosMini`)
// que SÍ se sincroniza, porque a este tamaño pesa ~5 KB: 300 clientes con foto
// son 1.5 MB una sola vez, contra los 24 MB que costaría bajar las completas.
const MINI_LADO    = 96;
const MINI_CALIDAD = 0.55;

// Estado en memoria de cada formulario. 'f' = alta, 'e' = edición.
// v421: `sinLeer` = las fotos del cliente que fotosCargar todavía no pudo
// leer (Firebase no contestó, o el gestor guardó antes). Lo que no se sabe
// no se escribe: antes fotosGuardarPara mandaba {persona:null,
// domicilio:null} y BORRABA las fotos del cliente. Kotlin
// (FormularioCliente.planFotos) hace lo mismo desde la v419.
const _st = {
  f: { persona: null, domicilio: null, cargadoDe: null, sinLeer: {} },
  e: { persona: null, domicilio: null, cargadoDe: null, sinLeer: {} },
};

/** v421: el gestor tomó o quitó esa foto: ya se sabe qué va. */
function _fijarFoto(p, tipo, valor) {
  if (!_st[p]) return;
  _st[p][tipo] = valor;
  if (_st[p].sinLeer) delete _st[p].sinLeer[tipo];
}

// ───────────────────────────────────────────────────────────────────────────
// Compresión
// ───────────────────────────────────────────────────────────────────────────

function _leerArchivo(file) {
  return new Promise((ok, err) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => err(new Error('No se pudo leer el archivo.'));
    r.readAsDataURL(file);
  });
}

function _cargarImagen(dataUrl) {
  return new Promise((ok, err) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => err(new Error('El archivo no es una imagen válida.'));
    im.src = dataUrl;
  });
}

async function _reducir(dataUrl, maxLado, calidad) {
  const im = await _cargarImagen(dataUrl);
  let { width: w, height: h } = im;
  if (Math.max(w, h) > maxLado) {
    const f = maxLado / Math.max(w, h);
    w = Math.round(w * f); h = Math.round(h * f);
  }
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(im, 0, 0, w, h);
  return cv.toDataURL('image/jpeg', calidad);
}

async function _comprimir(file, maxLado) {
  return _reducir(await _leerArchivo(file), maxLado, CALIDAD);
}

function _pesoKB(dataUrl) {
  // base64 infla ~4/3; se descuenta el encabezado "data:image/jpeg;base64,"
  const b64 = String(dataUrl || '').split(',')[1] || '';
  return Math.round(b64.length * 0.75 / 1024);
}

// ───────────────────────────────────────────────────────────────────────────
// Miniaturas para las tarjetas del listado
// ───────────────────────────────────────────────────────────────────────────

// { idCliente: dataUrl }. Se llena una vez al arrancar y se mantiene al día
// por el listener de Firebase. Solo tienen entrada los clientes con foto.
const _minis = Object.create(null);

/** La usa renderClientes para decidir si pinta foto o iniciales. */
window.fotoMini = function (clienteId) {
  return _minis[clienteId] || null;
};

// Suscripción única. Cuando llegan o cambian las miniaturas se repinta el
// listado, si esa vista existe.
if (typeof window._fotoMiniListen === 'function') {
  window._fotoMiniListen((datos) => {
    for (const k of Object.keys(_minis)) delete _minis[k];
    if (datos) for (const [k, v] of Object.entries(datos)) if (v) _minis[k] = v;
    if (typeof window.cli2Render === 'function') window.cli2Render();
  });
}

/**
 * Genera y sube la miniatura de un cliente a partir de su foto de persona.
 * Se usa al guardar y también para rellenar clientes fotografiados antes de
 * que existieran las miniaturas.
 */
async function _subirMini(clienteId, fotoPersona) {
  if (!clienteId || typeof window._fotoMiniSet !== 'function') return;
  try {
    if (!fotoPersona) { await window._fotoMiniSet(clienteId, null); return; }
    const mini = await _reducir(fotoPersona, MINI_LADO, MINI_CALIDAD);
    _minis[clienteId] = mini;
    await window._fotoMiniSet(clienteId, mini);
  } catch (e) { /* sin red: se reintenta la próxima vez que se guarde */ }
}

// ───────────────────────────────────────────────────────────────────────────
// Interfaz
// ───────────────────────────────────────────────────────────────────────────

const ETIQUETA = { persona: 'Persona', domicilio: 'Domicilio' };

function _plantilla(p) {
  const tarjeta = (tipo) => `
    <div style="flex:1;min-width:132px">
      <div style="font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);margin-bottom:6px">${ETIQUETA[tipo]}</div>
      <div id="${p}-foto-${tipo}-box"
           style="position:relative;width:100%;aspect-ratio:3/4;border:1.5px dashed var(--border);border-radius:10px;background:var(--bg);display:flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer"
           onclick="window.fotoTocar('${p}','${tipo}')">
        <span id="${p}-foto-${tipo}-ph" style="font-size:11px;color:var(--muted);text-align:center;padding:8px">Tomar foto</span>
        <img id="${p}-foto-${tipo}-img" style="display:none;width:100%;height:100%;object-fit:cover" alt="">
      </div>
      <input type="file" accept="image/*" capture="environment" id="${p}-foto-${tipo}-input"
             style="display:none" onchange="window.fotoCapturar(this,'${p}','${tipo}')">
      <div style="display:flex;gap:6px;margin-top:6px">
        <button type="button" class="btn btn-ghost" style="flex:1;font-size:11px;padding:5px 6px"
                id="${p}-foto-${tipo}-btn" onclick="window.fotoTocar('${p}','${tipo}')">Cámara</button>
        <button type="button" class="btn btn-ghost" style="font-size:11px;padding:5px 8px;display:none"
                id="${p}-foto-${tipo}-del" onclick="window.fotoQuitar('${p}','${tipo}')">Quitar</button>
      </div>
    </div>`;

  return `
    <div class="form-group" style="grid-column:1/-1">
      <label>Fotografías</label>
      <div style="display:flex;gap:10px">
        ${tarjeta('persona')}
        ${tarjeta('domicilio')}
      </div>
      <div id="${p}-foto-msg" style="font-size:11px;margin-top:8px;min-height:14px;color:var(--muted)"></div>
    </div>`;
}

/** Inyecta el bloque en el hueco <div id="{p}-fotos-slot"></div>. */
export function montarBloqueFotos(p) {
  const slot = document.getElementById(`${p}-fotos-slot`);
  if (!slot || slot.dataset.montado) return;
  slot.innerHTML = _plantilla(p);
  slot.dataset.montado = '1';
  _pintar(p);
}

function _msg(p, txt, color) {
  const el = document.getElementById(`${p}-foto-msg`);
  if (el) { el.style.color = color || 'var(--muted)'; el.textContent = txt || ''; }
}

function _pintar(p) {
  const st = _st[p];
  for (const tipo of ['persona', 'domicilio']) {
    const img = document.getElementById(`${p}-foto-${tipo}-img`);
    const ph  = document.getElementById(`${p}-foto-${tipo}-ph`);
    const del = document.getElementById(`${p}-foto-${tipo}-del`);
    const btn = document.getElementById(`${p}-foto-${tipo}-btn`);
    if (!img) continue;

    if (st[tipo]) {
      img.src = st[tipo]; img.style.display = 'block';
      if (ph) ph.style.display = 'none';
      if (del) del.style.display = '';
      if (btn) btn.textContent = 'Cambiar';
    } else {
      img.removeAttribute('src'); img.style.display = 'none';
      if (ph) ph.style.display = '';
      if (del) del.style.display = 'none';
      if (btn) btn.textContent = 'Cámara';
    }
  }
}

// ───────────────────────────────────────────────────────────────────────────
// Handlers (expuestos en window porque los llama el HTML inline)
// ───────────────────────────────────────────────────────────────────────────

window.fotoTocar = function (p, tipo) {
  // Si el plugin nativo de cámara cargó (ver index.html), lo usamos:
  // dispara el permiso de verdad y abre la cámara del sistema.
  // Si no (navegador normal, o el plugin no cargó), cae al <input capture>
  // de siempre, igual que antes.
  if (window.__tomarFotoNativa) {
    _fotoNativaFlow(p, tipo);
    return;
  }
  // Dentro del APK, sin el plugin cargado, el <input capture> normalmente
  // no abre nada (por eso "la cámara no abre"). Se avisa en vez de fallar
  // en silencio, para no hacer perder tiempo tocando un botón que no hace nada.
  const nativo = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform();
  if (nativo) {
    _msg(p, 'La cámara nativa no cargó. Ve a Ajustes → Permisos → Copiar diagnóstico y mándalo para corregirlo.', 'var(--red)');
    return;
  }
  document.getElementById(`${p}-foto-${tipo}-input`)?.click();
};

async function _fotoNativaFlow(p, tipo) {
  _msg(p, 'Abriendo cámara…');
  try {
    const dataUrl = await window.__tomarFotoNativa();
    const reducido = await _reducir(dataUrl, MAX_LADO[tipo], CALIDAD);
    const kb = _pesoKB(reducido);
    if (kb > LIMITE_KB) {
      _msg(p, `La imagen quedó en ${kb} KB, demasiado pesada. Intenta con menos detalle.`, 'var(--red)');
      return;
    }
    _fijarFoto(p, tipo, reducido);   // v421
    _pintar(p);
    _msg(p, `${ETIQUETA[tipo]}: ${kb} KB. Se guarda al guardar el cliente.`, 'var(--green)');
  } catch (e) {
    const msg = String((e && e.message) || e || '');
    if (msg === 'sin_permiso_camara') {
      _msg(p, 'Falta el permiso de cámara. Ve a Ajustes → Permisos, o a los ajustes de Android de esta app.', 'var(--red)');
    } else if (/cancel/i.test(msg)) {
      _msg(p, ''); // el usuario canceló, no es un error
    } else {
      _msg(p, 'No se pudo tomar la foto.', 'var(--red)');
    }
  }
}

/**
 * Puente para la hoja nativa de Nuevo Cliente: recibe una foto YA
 * capturada por window.__tomarFotoNativa() del lado Kotlin (que ya
 * maneja su propia UI de estado, por eso este puente no toca _msg),
 * y aplica EXACTAMENTE la misma compresión y límite de tamaño que
 * _fotoNativaFlow() ya usa (_reducir, MAX_LADO, CALIDAD, LIMITE_KB),
 * fijando el resultado en _st[p][tipo] — el mismo estado que
 * guardarCliente() ya consulta vía window.fotosGuardarPara(). Se
 * expone así porque _st es privado al módulo (const de nivel de
 * módulo, no en window): Kotlin no puede escribirlo directo. El
 * resultado se expone en variables globales que Kotlin sondea, mismo
 * patrón ya usado para el resto de los puentes nativos.
 */
window.fotosSetDesdeNativo = async function(p, tipo, dataUrl){
  window.__nuevoClienteFotoGuardarRes = null;
  window.__nuevoClienteFotoGuardarErr = null;
  // v421: sin foto = el gestor la quitó en la hoja (o nunca la tomó). La
  // hoja nativa lo avisa en cada intento de guardar: si un intento anterior
  // falló, _st conservaba la foto que el gestor ya había quitado y se
  // guardaba con el cliente.
  if (!dataUrl) {
    _fijarFoto(p, tipo, null);
    window.__nuevoClienteFotoGuardarRes = 'ok';
    return;
  }
  try {
    const reducido = await _reducir(dataUrl, MAX_LADO[tipo], CALIDAD);
    const kb = _pesoKB(reducido);
    if (kb > LIMITE_KB) {
      window.__nuevoClienteFotoGuardarErr = `La imagen de ${ETIQUETA[tipo]} quedó en ${kb} KB, demasiado pesada.`;
      return;
    }
    _fijarFoto(p, tipo, reducido);   // v421
    window.__nuevoClienteFotoGuardarRes = 'ok';
  } catch(e) {
    window.__nuevoClienteFotoGuardarErr = String((e && e.message) || e || 'error');
  }
};

window.fotoCapturar = async function (input, p, tipo) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  _msg(p, 'Procesando…');
  try {
    const dataUrl = await _comprimir(file, MAX_LADO[tipo]);
    const kb = _pesoKB(dataUrl);
    if (kb > LIMITE_KB) {
      _msg(p, `La imagen quedó en ${kb} KB, demasiado pesada. Intenta con menos detalle.`, 'var(--red)');
      return;
    }
    _fijarFoto(p, tipo, dataUrl);   // v421
    _pintar(p);
    _msg(p, `${ETIQUETA[tipo]}: ${kb} KB. Se guarda al guardar el cliente.`, 'var(--green)');
  } catch (e) {
    _msg(p, 'No se pudo procesar la imagen.', 'var(--red)');
  }
};

window.fotoQuitar = function (p, tipo) {
  _fijarFoto(p, tipo, null);   // v421
  _pintar(p);
  _msg(p, `${ETIQUETA[tipo]}: se quitará al guardar.`, 'var(--muted)');
};

// ───────────────────────────────────────────────────────────────────────────
// Persistencia — usa los puentes window._foto* definidos en el HTML
// ───────────────────────────────────────────────────────────────────────────

/** Vacía el formulario. Se llama desde limpiarForm(). */
window.fotosLimpiar = function (p) {
  _st[p] = { persona: null, domicilio: null, cargadoDe: null, sinLeer: {} };
  _pintar(p);
  _msg(p, '');
};

/** Carga las fotos existentes de un cliente en el editor. */
window.fotosCargar = async function (p, clienteId) {
  // v421: hasta que contesta, las dos fotos son «sin leer»: guardar no las toca.
  _st[p] = { persona: null, domicilio: null, cargadoDe: clienteId, sinLeer: clienteId ? { persona: true, domicilio: true } : {} };
  _pintar(p);
  if (!clienteId || typeof window._fotoGet !== 'function') return;
  try {
    const d = await window._fotoGet(clienteId);
    const st = _st[p];
    if (st.cargadoDe !== clienteId) return;   // se cerró o cambió de cliente
    // v421: sin nodo = no tiene fotos (ya se sabe). Lo que el gestor tomó o
    // quitó mientras tanto gana: solo se llena lo que seguía sin leer.
    for (const tipo of ['persona', 'domicilio']) {
      if (st.sinLeer && st.sinLeer[tipo]) { st[tipo] = (d && d[tipo]) || null; delete st.sinLeer[tipo]; }
    }
    if (!d) return;
    _pintar(p);
    // Relleno perezoso: cliente fotografiado antes de que hubiera miniaturas.
    if (d.persona && !_minis[clienteId]) _subirMini(clienteId, d.persona);
  } catch (e) {
    _msg(p, 'No se pudieron cargar las fotos guardadas.', 'var(--red)');
  }
};

/**
 * Escribe las fotos del formulario `p` en fotosClientes/{clienteId}.
 * Devuelve {fotoPersona, fotoDomicilio} para guardarlas como banderas en el
 * registro del cliente. Nunca lanza: una falla de foto no debe tumbar el
 * guardado del cliente.
 */
window.fotosGuardarPara = async function (clienteId, p) {
  const st = _st[p];
  // v421: lo que fotosCargar no pudo leer no se escribe, ni su bandera, ni
  // (si es la persona) la miniatura. Antes se borraba.
  const sabe = tipo => !(st.sinLeer && st.sinLeer[tipo]);
  const flags = {};
  if (sabe('persona')) flags.fotoPersona = !!st.persona;
  if (sabe('domicilio')) flags.fotoDomicilio = !!st.domicilio;
  if (!clienteId || typeof window._fotoSet !== 'function') return flags;
  const datos = {};
  if (sabe('persona')) datos.persona = st.persona || null;
  if (sabe('domicilio')) datos.domicilio = st.domicilio || null;
  if (!Object.keys(datos).length) return flags;
  datos.actualizado = new Date().toISOString();
  try {
    await window._fotoSet(clienteId, datos);
    if (sabe('persona')) await _subirMini(clienteId, st.persona);
  } catch (e) {
    _msg(p, 'El cliente se guardó, pero las fotos no subieron. Reintenta desde Editar.', 'var(--red)');
  }
  return flags;
};

/** Borra el nodo de fotos de un cliente. Se llama al eliminar el cliente. */
window.fotosBorrarTodas = async function (clienteId) {
  if (!clienteId || typeof window._fotoDel !== 'function') return;
  delete _minis[clienteId];
  try { await window._fotoDel(clienteId); } catch (e) { /* sin foto o sin red */ }
  try { if (window._fotoMiniSet) await window._fotoMiniSet(clienteId, null); } catch (e) { /* */ }
};

window.montarBloqueFotos = montarBloqueFotos;

// El formulario de alta existe desde el arranque, así que se monta una vez.
// El del editor se monta al abrir el modal (openEditModal), porque ese HTML
// se puebla en ese momento.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => montarBloqueFotos('f'));
} else {
  montarBloqueFotos('f');
}
