// ═══════════════════════════════════════════════════════════════
// ia-shared.js — Utilidades compartidas entre los generadores IA
// Estado y toggle global Panel v1/v2, común a mensaje normal, negociación y directos.
// ES module: exporta lo que otros módulos IA necesitan; importa BUILD_IA/renderPanelV2
// de ia-mensajes.js (dependencia circular soportada: solo se usan dentro de funciones,
// nunca en la ejecución top-level del módulo).
// (El setTimeout de inicialización va al final de este archivo, pero corre
// después de que TODOS los módulos IA hayan cargado, gracias al grafo de imports ESM).
// ═══════════════════════════════════════════════════════════════

import { BUILD_IA, renderPanelV2 } from './ia-mensajes.js';

export let _iaPanelV2 = (function(){ try{ return localStorage.getItem('iaPanelV2')==='1'; }catch(e){ return false; } })();

export function renderPanelChips(){
  const html = [{v:false,l:'⚙️ Panel v1'},{v:true,l:'🚀 Panel v2'}].map(o=>
    `<button type="button" class="ia-tono-chip${o.v===_iaPanelV2?' active':''}" onclick="window.setPanelIAv2(${o.v})">${o.l}</button>`
  ).join('') + `<span style="font-size:11px;color:var(--muted);align-self:center;font-family:'DM Mono',monospace">· ${BUILD_IA}</span>`;
  for(const id of ['ia-modo-chips','neg-modo-chips','dir-modo-chips']){
    const c=document.getElementById(id); if(c) c.innerHTML=html;
  }
}

// ── Extensiones registrables del toggle: cada módulo (negociación, directos) que necesite
// mostrar/ocultar su propio panel v2 cuando cambia _iaPanelV2 se registra aquí, en vez de
// reasignar aplicarPanelUI directamente (eso rompería el import de solo lectura de ESM).
const _panelUIExtensions = [];
export function registerPanelUIExtension(fn){ _panelUIExtensions.push(fn); }

export function aplicarPanelUI(){
  const p1=document.getElementById('ia1-panel'), p2=document.getElementById('ia2-panel');
  if(p1) p1.style.display=_iaPanelV2?'none':'';
  if(p2) p2.style.display=_iaPanelV2?'':'none';
  if(_iaPanelV2) renderPanelV2();
  for(const ext of _panelUIExtensions) ext();
}

window.setPanelIAv2 = function(v){
  _iaPanelV2=!!v;
  try{ localStorage.setItem('iaPanelV2', _iaPanelV2?'1':'0'); }catch(e){}
  try{ renderPanelChips(); aplicarPanelUI(); }catch(e){ console.error('[ConvAU panel]', e); }
};

// ═ INIT DIFERIDO Y BLINDADO ═ setTimeout(0) corre DESPUÉS de que todo el script cargó:
// la TDZ es imposible por construcción, y el try/catch garantiza que un error del panel
// jamás vuelva a tumbar el resto de la app (Hoy, WhatsApp, Ajustes).
setTimeout(function(){
  try{ renderPanelChips(); aplicarPanelUI(); }
  catch(e){ console.error('[ConvAU init panel v2]', e); }
},0);
