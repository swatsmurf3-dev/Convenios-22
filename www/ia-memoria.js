// ═══════════════════════════════════════════════════════════════
// ia-memoria.js — LA MEMORIA DE LOS MENSAJES, DONDE KOTLIN LA LEA (v418)
// ═══════════════════════════════════════════════════════════════
//
// QUÉ GUARDA
// Las cinco familias de claves que evitan que los mensajes salgan
// calcados (ver PREFIJOS_MEMORIA_IA en ia-entrada.js):
//   iaPrevMsg:   el último mensaje a este cliente en esta situación
//   iaVar:       aperturas y cierres recientes, entre clientes (ficha,
//                recado, neg, dir…)
//   iaHistorial: la conversación por teléfono (lo que dijo / se le mandó)
//   iaContacto:  la ficha de un número de Mensajes Directos
//   iaPalancas:  las palancas de los dos últimos mensajes, por cliente
//
// POR QUÉ SALE DE localStorage
// localStorage vive dentro del WebView: Kotlin no lo puede leer. El día
// que la hoja Mensaje llame al servidor sin pasar por JS (paso 5 de
// MIGRACION.md), tiene que poder mandar esta memoria y guardar la nueva.
// Así que se guarda en SharedPreferences, con el plugin MemoriaIA
// (native-plugins/memoria/), que ambos lados leen.
//
// CÓMO, SIN FRENAR A NADIE
// Los generadores leen la memoria de forma SÍNCRONA, a media función.
// Una ida y vuelta por el puente en cada lectura sería lenta y además
// asíncrona. Por eso:
//   · al cargar se pide TODO una vez (leerTodo) y se queda una copia en
//     memoria; desde ahí las lecturas salen de la copia;
//   · cada escritura va a la copia al momento y al plugin en segundo
//     plano (juntas, una vez por vuelta del bucle de eventos);
//   · y TAMBIÉN a localStorage. No por costumbre: localStorage sigue
//     siendo el respaldo al día. Mientras la copia no ha llegado (los
//     primeros milisegundos) se lee de ahí; si el plugin no existe
//     (versión web) o falla, todo sigue por ahí como en la v417; y si el
//     interruptor MEMORIA_NATIVA se apaga, no se pierde nada.
//
// LA PRIMERA VEZ se copia lo que ya había en localStorage (migración).
// Y SE RESPETA LO DE HOY: es un solo almacén para el teléfono, no uno
// por gestor, igual que localStorage — y al cambiar de gestor se borra
// lo mismo que borra _fijarGestor en index.html (historial, previo y
// variedad; ni contacto ni palancas, que hoy tampoco se borran).
// ═══════════════════════════════════════════════════════════════

import { PREFIJOS_MEMORIA_IA } from './ia-entrada.js';

const _esDeMemoria = k => PREFIJOS_MEMORIA_IA.some(p => String(k).indexOf(p) === 0);
const _traza = (donde, e) => { try { window._traza && window._traza('ia-memoria/' + donde, e); } catch (err) { /* nada */ } };

function _ls() {
  try { return window.localStorage || null; } catch (e) { return null; }
}
function _lsLeer(k) {
  try { const ls = _ls(); return ls ? ls.getItem(k) : null; } catch (e) { _traza('lsLeer', e); return null; }
}
function _lsEscribir(k, v) {
  try {
    const ls = _ls(); if (!ls) return;
    if (v == null) ls.removeItem(k); else ls.setItem(k, v);
  } catch (e) { _traza('lsEscribir', e); }
}
// Las claves de localStorage como las enumeraba la v417 (Object.keys).
function _lsClaves() {
  try { const ls = _ls(); return ls ? Object.keys(ls) : []; } catch (e) { _traza('lsClaves', e); return []; }
}

/** El plugin, solo si de verdad tiene los dos métodos. */
function _plugin() {
  try {
    const P = window.Capacitor && window.Capacitor.Plugins;
    const m = P && P.MemoriaIA;
    return (m && typeof m.leerTodo === 'function' && typeof m.escribir === 'function') ? m : null;
  } catch (e) { return null; }
}

/**
 * @param {{nativa: boolean, alCargar?: function}} o
 *   nativa    MEMORIA_NATIVA (ia-mensajes.js). En false, esto es
 *             localStorage y nada más, como en la v417.
 *   alCargar  se llama una vez, cuando la copia del plugin ya está (la
 *             purga del historial vencido vuelve a correr sobre ella).
 */
export function crearMemoriaIA(o) {
  const plugin = (o && o.nativa) ? _plugin() : null;
  let copia = null;          // Map: la memoria del plugin, cuando ya llegó
  let caido = !plugin;       // sin plugin o con el plugin fallando: localStorage
  let motivo = plugin ? 'cargando' : ((o && o.nativa) ? 'sin plugin' : 'apagada');
  const pendientes = [];     // lo escrito mientras la copia no llegaba
  let cola = null;           // cambios por mandar al plugin: { clave: texto | null }

  function _mandar(cambios, meta) {
    if (caido) return;
    Promise.resolve()
      .then(() => plugin.escribir(Object.assign({ cambios }, meta || {})))
      .catch(e => _traza('escribir', e));
  }
  function _encolar(k, v) {
    if (caido) return;
    if (!copia) pendientes.push([k, v]);
    else if (v == null) copia.delete(k); else copia.set(k, v);
    if (!cola) {
      cola = {};
      // Una sola llamada al puente por vuelta: generar un mensaje escribe
      // cuatro o cinco claves seguidas.
      Promise.resolve().then(() => { const c = cola; cola = null; _mandar(c); });
    }
    cola[k] = (v == null) ? null : v;
  }

  const m = {
    leer(k) {
      if (copia) return copia.has(k) ? copia.get(k) : null;
      return _lsLeer(k);
    },
    escribir(k, v) {
      const t = String(v);
      _lsEscribir(k, t);
      _encolar(k, t);
    },
    borrar(k) {
      _lsEscribir(k, null);
      _encolar(k, null);
    },
    /** Las claves guardadas (con la copia, solo las de memoria). */
    claves() {
      return copia ? [...copia.keys()] : _lsClaves();
    },
    /**
     * Borra del almacén nativo todo lo que empiece por alguno de los
     * prefijos, y anota de qué gestor es ahora. Lo llama _fijarGestor
     * (index.html) al cambiar de gestor, después de borrar lo mismo de
     * localStorage. Si la copia aún no llegó, se hace al llegar (y el
     * gestor lo toma de localStorage, que _fijarGestor ya escribió).
     */
    borrarPrefijos(prefijos, gestor) {
      const ps = (prefijos || []).map(String);
      if (caido) return;
      if (!copia) { pendientes.push({ prefijos: ps }); return; }
      for (const k of [...copia.keys()]) if (ps.some(p => k.indexOf(p) === 0)) _encolar(k, null);
      if (gestor) _mandar({}, { gestor: String(gestor) });
    },
    /** Para diagnóstico: de dónde se lee y por qué. */
    estado() {
      return { fuente: copia ? 'nativa' : 'localStorage', motivo, claves: copia ? copia.size : null };
    },
  };

  // ── LO QUE ESCRIBE KOTLIN (v419) ─────────────────────────────────
  // La hoja Mensaje de Kotlin guarda en SharedPreferences lo que le dice
  // el servidor (y el turno al enviar) sin pasar por aquí. El plugin avisa
  // con 'memoriaCambio' {cambiosJson: {clave: texto | null}} y se pone lo
  // mismo en la copia y en localStorage, sin mandarlo de vuelta (ya está
  // allá). Callado: con el WebView apagado nadie escucha y no pasa nada.
  // Si la copia no ha llegado, se apunta como lo escrito mientras cargaba.
  if (plugin && typeof plugin.addListener === 'function') {
    try {
      plugin.addListener('memoriaCambio', d => {
        let cambios = null;
        try { cambios = JSON.parse((d && d.cambiosJson) || '{}'); } catch (e) { _traza('memoriaCambio', e); return; }
        if (!cambios || typeof cambios !== 'object' || Array.isArray(cambios)) return;
        for (const k of Object.keys(cambios)) {
          if (!_esDeMemoria(k)) continue;
          const t = (typeof cambios[k] === 'string') ? cambios[k] : null;
          _lsEscribir(k, t);
          if (caido) continue;
          if (!copia) pendientes.push([k, t]);
          else if (t == null) copia.delete(k); else copia.set(k, t);
        }
      });
    } catch (e) { _traza('memoriaCambio', e); }
  }

  if (plugin) {
    Promise.resolve()
      .then(() => plugin.leerTodo())
      .then(r => {
        if (!r || typeof r !== 'object' || !r.datos || typeof r.datos !== 'object' || Array.isArray(r.datos)) {
          throw new Error('el plugin contestó sin datos');
        }
        const mapa = new Map();
        for (const k of Object.keys(r.datos)) {
          const v = r.datos[k];
          if (typeof v === 'string' && _esDeMemoria(k)) mapa.set(k, v);
        }
        const cambios = {};
        const gestor = _lsLeer('gestorActivo') || '';

        if (r.migrado !== true) {
          // LA PRIMERA VEZ: localStorage tiene todo (también lo escrito en
          // este arranque, que va a los dos lados). El nativo queda igual.
          const desdeLs = new Map();
          for (const k of _lsClaves()) {
            if (!_esDeMemoria(k)) continue;
            const v = _lsLeer(k);
            if (v != null) desdeLs.set(k, v);
          }
          for (const k of mapa.keys()) if (!desdeLs.has(k)) cambios[k] = null;
          for (const [k, v] of desdeLs) if (mapa.get(k) !== v) cambios[k] = v;
          mapa.clear();
          for (const [k, v] of desdeLs) mapa.set(k, v);
        } else if (r.gestor && gestor && r.gestor !== gestor) {
          // Otro gestor desde el último arranque (_fijarGestor corrió antes
          // de que esto cargara): se borra lo que borra allá.
          for (const k of [...mapa.keys()]) {
            if (['iaHistorial:', 'iaPrevMsg:', 'iaVar:'].some(p => k.indexOf(p) === 0)) { mapa.delete(k); cambios[k] = null; }
          }
        }
        // Lo escrito mientras se cargaba: al plugin ya se mandó, en orden.
        for (const op of pendientes) {
          if (Array.isArray(op)) { if (op[1] == null) mapa.delete(op[0]); else mapa.set(op[0], op[1]); }
          else for (const k of [...mapa.keys()]) {
            if (op.prefijos.some(p => k.indexOf(p) === 0)) { mapa.delete(k); cambios[k] = null; }
          }
        }
        pendientes.length = 0;
        copia = mapa;
        motivo = (r.migrado !== true) ? 'migrada de localStorage' : 'nativa';
        _mandar(cambios, { migrado: true, gestor });
        if (o && typeof o.alCargar === 'function') {
          try { o.alCargar(); } catch (e) { _traza('alCargar', e); }
        }
      })
      .catch(e => {
        // Sin copia no pasa nada: localStorage está al día. Se deja de
        // mandar al plugin para no tener dos verdades a medias.
        caido = true;
        pendientes.length = 0;
        motivo = 'plugin falló: ' + String((e && (e.message || e.errorMessage)) || e);
        _traza('leerTodo', e);
      });
  }
  return m;
}
