// ═══════════════════════════════════════════════════════════════
// zonas-grupos.js — Agrupar colonias en zonas de trabajo (Ajustes → Zonas)
//
// ES module. La cuenta vive en agrupar-zonas.js (puro, se prueba en
// node); aquí solo lo que toca Firebase y localStorage. DB, getList,
// ref, db, get, update y push llegan por el puente window.X de
// index.html. El panel lo arma _ajCamposGrupos en index.html.
// ═══════════════════════════════════════════════════════════════

import { proponerGrupos, planDeAgrupar, planDeDesagrupar } from './agrupar-zonas.js';

/** Aviso de avance en la franja del panel de Ajustes. */
function _grpAvance(texto){
  try{ if(window._ajAvisoRapido) window._ajAvisoRapido(texto, ''); }catch(err){ window._traza && window._traza("zonas-grupos/_grpAvance", err); }
}

/** Devuelve el control al navegador para que alcance a pintar. */
function _grpRespirar(){
  return new Promise(r => setTimeout(r, 0));
}

// ═══════════════════════════════════════════════════════════════
// AGRUPAR ZONAS — el puente
//
// La cuenta y el plan viven en agrupar-zonas.js, que no sabe nada de
// Firebase ni del DOM y se prueba entero en node. Aquí solo está lo que
// toca la base: leer la cartera, escribir en tandas y guardar el recibo.
//
// Vivía dentro de import-clientes.js porque compartía el lote de
// escritura con el importador. El importador se retiró en la v415 (no
// se usaba) y esto se quedó: el gestor sigue agrupando colonias en
// zonas de trabajo desde Ajustes → Zonas.
// ═══════════════════════════════════════════════════════════════

// Las colonias que el gestor sacó a mano. SOBREVIVEN a la propuesta: si
// dijo que Praderas no va con Framboyanes, no tiene que volver a decirlo
// la próxima vez que se calcule.
const GRP_EXCLUIDAS_LS_KEY = 'convau_grupos_excluidas_v1';
const GRP_RECIBO_LS_KEY    = 'convau_grupos_recibo_v1';

let _grpPropuesta = null;

function _grpLeerExcluidas(){
  try{
    const t = localStorage.getItem(GRP_EXCLUIDAS_LS_KEY);
    const a = t ? JSON.parse(t) : [];
    return Array.isArray(a) ? a : [];
  }catch(err){ window._traza && window._traza('zonas-grupos/_grpLeerExcluidas', err); return []; }
}
function _grpGuardarExcluidas(a){
  try{ localStorage.setItem(GRP_EXCLUIDAS_LS_KEY, JSON.stringify(a)); }
  catch(err){ window._traza && window._traza('zonas-grupos/_grpGuardarExcluidas', err); }
}
function _grpLeerRecibo(){
  try{
    const t = localStorage.getItem(GRP_RECIBO_LS_KEY);
    return t ? JSON.parse(t) : null;
  }catch(err){ window._traza && window._traza('zonas-grupos/_grpLeerRecibo', err); return null; }
}
function _grpGuardarRecibo(r){
  try{ localStorage.setItem(GRP_RECIBO_LS_KEY, JSON.stringify(r)); }
  catch(err){ window._traza && window._traza('zonas-grupos/_grpGuardarRecibo', err); }
}
function _grpBorrarRecibo(){
  try{ localStorage.removeItem(GRP_RECIBO_LS_KEY); }
  catch(err){ window._traza && window._traza('zonas-grupos/_grpBorrarRecibo', err); }
}

/** Recalcula la propuesta con las exclusiones puestas. No escribe nada. */
window._grpCalcular = function(){
  const cartera = window.getList ? window.getList() : [];
  const excluidas = _grpLeerExcluidas();
  const p = proponerGrupos(cartera, {excluidas});
  const plan = planDeAgrupar(cartera, p.grupos);
  _grpPropuesta = {...p, excluidas, cambios: plan.cambios,
                   zonasARetirar: plan.zonasARetirar, cartera: cartera.length};
  return _grpPropuesta;
};

window._grpEstado = function(){
  return {propuesta: _grpPropuesta, excluidas: _grpLeerExcluidas(), recibo: _grpLeerRecibo()};
};

window._grpCerrar = function(){ _grpPropuesta = null; };

/** Saca una colonia del grupo donde cayó y recalcula. */
window._grpExcluir = function(zona){
  const z = String(zona || '').trim();
  if(!z) return _grpPropuesta;
  const a = _grpLeerExcluidas();
  if(!a.includes(z)){ a.push(z); _grpGuardarExcluidas(a); }
  return window._grpCalcular();
};

/** Devuelve todas las exclusiones y recalcula desde cero. */
window._grpOlvidarExclusiones = function(){
  _grpGuardarExcluidas([]);
  return window._grpCalcular();
};

/**
 * Escribe la zona nueva en los clientes que se mueven, y ajusta el
 * catálogo.
 *
 * EL ORDEN IMPORTA: primero la gente,
 * luego el catálogo. Si fallara a la mitad, un cliente con una zona que
 * no está en el catálogo se ve raro en el tablero, mientras que un
 * nombre de más en el catálogo no le hace nada a nadie.
 */
window._grpAplicar = async function(){
  if(!_grpPropuesta) return {ok:false, mensaje:'No hay ninguna propuesta calculada.'};
  if(!window.ref || !window.db || !window.update){
    return {ok:false, mensaje:'No hay conexión con Firebase.'};
  }
  const cambios = _grpPropuesta.cambios || [];
  if(!cambios.length) return {ok:false, mensaje:'No hay ningún cliente que cambiar de zona.'};

  const hechos = [];
  const zonasAltas = [], zonasBajas = [];
  const TANDA = 100;

  try{
    for(let i = 0; i < cambios.length; i += TANDA){
      const tanda = cambios.slice(i, i + TANDA);
      _grpAvance(`Reagrupando ${Math.min(i + tanda.length, cambios.length)} de ${cambios.length}…`);
      await _grpRespirar();
      const rutas = {};
      for(const c of tanda) rutas[`clientes/${c.clave}/zona`] = c.a;
      await window.update(window.ref(window.db), rutas);
      hechos.push(...tanda);
    }

    // ── EL CATÁLOGO, CON LAS CLAVES REALES ─────────────────────────
    // Se lee la base en vez de fiarse de window.getZonas(), que da los
    // NOMBRES y no las claves. Borrar por nombre borraría también la
    // entrada de un gestor que tuviera esa colonia por su cuenta.
    _grpAvance('Ajustando el catálogo de zonas…');
    await _grpRespirar();
    const snap = await window.get(window.ref(window.db, 'zonas'));
    const data = (snap && snap.val()) || {};
    const rutas = {};

    const retirar = new Set((_grpPropuesta.zonasARetirar || []).map(z => String(z).trim()));
    for(const [clave, nombre] of Object.entries(data)){
      if(retirar.has(String(nombre || '').trim())){
        rutas[`zonas/${clave}`] = null;
        zonasBajas.push({clave, nombre});
      }
    }
    const hay = new Set(Object.values(data).map(z => String(z || '').trim()));
    for(const g of (_grpPropuesta.grupos || [])){
      if(hay.has(g.nombre)) continue;
      const clave = window.push(window.ref(window.db, 'zonas')).key;
      rutas[`zonas/${clave}`] = g.nombre;
      zonasAltas.push({clave, nombre:g.nombre});
    }
    if(Object.keys(rutas).length) await window.update(window.ref(window.db), rutas);
  }catch(err){
    console.error('[ConvAU grupos] error aplicando', err);
    _grpGuardarRecibo({cambios:hechos, zonasAltas, zonasBajas, fecha:new Date().toISOString(), aMedias:true});
    return {ok:false, mensaje:`Falló a la mitad: se movieron ${hechos.length} cliente(s). ` +
      `Quedaron en el recibo, se pueden deshacer. Motivo: ${err && err.message ? err.message : 'error desconocido'}`};
  }

  _grpGuardarRecibo({cambios:hechos, zonasAltas, zonasBajas, fecha:new Date().toISOString(), aMedias:false});
  _grpPropuesta = null;
  return {ok:true, mensaje:`Listo: ${hechos.length} cliente(s) reagrupado(s)` +
    (zonasBajas.length ? `, ${zonasBajas.length} colonia(s) retiradas del catálogo` : '') +
    (zonasAltas.length ? ` y ${zonasAltas.length} dada(s) de alta` : '') + '.'};
};

/**
 * Cada cliente vuelve a SU colonia, la que traía en el recibo.
 *
 * No se recalcula nada: si la cartera cambió entre aplicar y deshacer,
 * un recálculo devolvería a un sitio que no es de donde salió.
 */
window._grpDeshacer = async function(){
  const recibo = _grpLeerRecibo();
  if(!recibo) return {ok:false, mensaje:'No hay ningún reagrupamiento que deshacer.'};
  if(!window.ref || !window.db || !window.update) return {ok:false, mensaje:'No hay conexión con Firebase.'};

  const plan = planDeDesagrupar(recibo);
  const TANDA = 100;
  try{
    for(let i = 0; i < plan.reponer.length; i += TANDA){
      const tanda = plan.reponer.slice(i, i + TANDA);
      _grpAvance(`Devolviendo ${Math.min(i + tanda.length, plan.reponer.length)} de ${plan.reponer.length}…`);
      await _grpRespirar();
      const rutas = {};
      for(const r of tanda) rutas[`clientes/${r.clave}/zona`] = r.zona;
      await window.update(window.ref(window.db), rutas);
    }
    // El catálogo vuelve por CLAVE: la
    // entrada que se retiró se repone con su nombre, y la que se dio de
    // alta se quita. Por nombre se llevaría por delante una entrada que
    // el gestor hubiera creado él mismo mientras tanto.
    const rutas = {};
    for(const z of (recibo.zonasBajas || [])) if(z.clave) rutas[`zonas/${z.clave}`] = z.nombre;
    for(const z of (recibo.zonasAltas || [])) if(z.clave) rutas[`zonas/${z.clave}`] = null;
    if(Object.keys(rutas).length){
      await _grpRespirar();
      await window.update(window.ref(window.db), rutas);
    }
  }catch(err){
    return {ok:false, mensaje:'No se pudo deshacer: ' + (err && err.message ? err.message : 'error desconocido')};
  }
  _grpBorrarRecibo();
  _grpPropuesta = null;
  return {ok:true, mensaje:`Deshecho: ${plan.reponer.length} cliente(s) devuelto(s) a su colonia.`};
};
