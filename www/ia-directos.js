// ═══════════════════════════════════════════════════════════════
// ia-directos.js — "Mensajes Directos" (panel "Ajustes")
// Mensajes de WhatsApp a contactos de campo ad-hoc, NO ligados a un cliente de la base.
// Incluye escaneo por foto de PAX y del Sistema Regional para precargar datos.
// window.generarMensajeDirecto (maneja v1 y v2 en una sola función, vía _iaPanelV2)
// window.enviarMensajeDirecto / window.limpiarFormDirecto
// CRÍTICO: prohibidas frases de enunciación de intención ("mi intención no es incomodarle").
// ES module. No depende de DB/_wk (Mensajes Directos no usa la base de clientes).
// ═══════════════════════════════════════════════════════════════

import { _iaPanelV2, registerPanelUIExtension , segundaVueltaIA } from './ia-shared.js';
import { validarSalidaIA, revisarYCorregirIA, cifrasAutorizadasIA } from './ia-guardrail.js';
import { campoTexto, campoNum, camposRestaurar, camposLimpiar } from './ia-campos.js';
// Los prompts de lectura por foto viven en ia-nucleo-escaneo.js: son
// puros y el servidor los sirve, para poder corregirlos con un
// despliegue el día que el PAX cambie una pantalla.
import { PAX_SCAN_PROMPT, SISTEMA_SCAN_PROMPT, WA_SCAN_PROMPT } from './ia-nucleo-escaneo.js';

// ── El prompt de escaneo, del servidor si se puede ───────────────────
// Pide el texto a Netlify; si no contesta en 6 segundos —o no contesta
// del todo— usa la copia que viaja en el APK. El escaneo nunca deja de
// funcionar por esto; lo único que se pierde es poder corregir la
// lectura con un despliegue.
//
// 6 segundos y no 12: esto es un paso PREVIO a la llamada real con la
// imagen, y sumarle 12 al escaneo se sentiría como que la app se
// quedó pensando.
async function _promptEscaneo(cual, respaldo){
  try{
    const ctrl=new AbortController();
    const reloj=setTimeout(()=>ctrl.abort(), 6000);
    const res=await fetch(ARMAR_PROMPT_URL, {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
      body: JSON.stringify({tipo:'escaneo', cual, cliente:{}})
    });
    clearTimeout(reloj);
    const js=await res.json();
    if(js && typeof js.prompt==='string' && js.prompt.length>200){
      console.log('[ConvAU escaneo] prompt '+cual+': servidor');
      return js.prompt;
    }
  }catch(e){ /* sin señal, función caída o lenta: se usa la copia local */ }
  console.log('[ConvAU escaneo] prompt '+cual+': teléfono');
  return respaldo;
}


import {
  BUILD_IA, TONOS_IA, SOLUCIONES_IA, EXTENSIONES_IA, ANGULOS_IA, GEMINI_PROXY_URL, ARMAR_PROMPT_URL,
  APERTURAS_ESTILO_IA, CIERRES_ESTILO_IA, PRESIONES_V2,
  APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG,
  obtenerArgumentosIA, obtenerConsecuenciasIA, obtenerBloqueNoRepetirIA,
  leerNumeroManualIA, estiloAleatorioIA, bloqueVariedadIA, variedadRegistrarIA,
  guardarPrevMsgIA, _v2Lbl, bloqueHoyIA,
  agregarTurnoHistorialIA, obtenerBloqueHistorialIA, obtenerBloqueMisMensajesIA,
  importarTurnosHistorialIA, contarTurnosHistorialIA, borrarHistorialIA, HISTORIAL_IA_MAX_DIAS,
  leerContactoIA, guardarContactoIA, borrarContactoIA, ultimoMensajeClienteIA,
  calcularSaldoConvenioIA
} from './ia-mensajes.js';
// El motor de Mensajes Directos vive en ia-nucleo-dir.js: es puro y el
// servidor lo importa igual que el teléfono. Aquí queda solo lo que
// necesita navegador — los chips, el escaneo por foto y el envío.
import {
  ESCENAS_DIR2, RESULTADOS_DIR2, RELACIONES_DIR2,
  MOTIVOS_DIR, ANGULOS_DIR, obtenerAnguloDir,
  ALTERNATIVAS_DIR, obtenerAlternativaDir, OBJECIONES_DIR,
  obtenerObjecionesDir, BENEFICIOS_DIR, obtenerBeneficiosDir,
  CIERRES_DIR, obtenerCierreDir, FEWSHOT_DIR,
  construirTurnosFewShotDir, LIMITES_DIR_V2, FORMULAS_PROHIBIDAS_DIR_V2,
  APERTURAS_DIR_V2, vetoTercerosDirV2, CANALES_PROHIBIDOS_DIR_V2,
  viasDePagoDirV2, empatiaDirV2, abonoParcialDirV2,
  facilitarRespuestaDirV2, CONTRAEJEMPLO_DIR_V2, construirSystemPromptDirV2,
  ESQUELETOS_DIR, BLOQUE_AVAL_DIR, construirBloqueDatosNegDir,
} from './ia-nucleo-dir.js';
import { renderPanelNeg2, construirSystemPromptNegV2, construirBloqueExcusaNegociacionIA,
         construirBloqueAlternativasNegociacionIA, obtenerEjemploFewShotNegociacionIA,
         EXTENSIONES_NEGOCIACION_IA, ESQUELETOS_NEG_IA } from './ia-negociacion.js';


// ── ESCANEO PAX para Mensajes Directos (contactos que NO están en la base) ──
// Sin cotejo de nombre contra un cliente existente — aquí, por definición, no hay registro
// previo con el que comparar (a diferencia del generador ligado a un cliente de la base).
let _dirPaxPendiente = null;

window.escanearPaxDir = async function(inputEl){
  const file = inputEl.files && inputEl.files[0];
  inputEl.value='';
  if(!file) return;
  const btn=document.getElementById('dir-pax-btn');
  const estadoEl=document.getElementById('dir-pax-estado');
  const confirmEl=document.getElementById('dir-pax-confirm');
  _dirPaxPendiente=null;
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  if(btn){ btn.disabled=true; btn.style.opacity='0.5'; } // evita doble toque mientras lee
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='🔄 Leyendo pantalla…'; }

  try{
    const base64 = await new Promise((res,rej)=>{
      const r=new FileReader();
      r.onload=()=>res(String(r.result).split(',')[1]||'');
      r.onerror=()=>rej(new Error('No se pudo leer la imagen.'));
      r.readAsDataURL(file);
    });

    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const res=await fetch(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({
             modelo,
             contents:[{parts:[
               {inline_data:{mime_type:file.type||'image/jpeg', data:base64}},
               {text: await _promptEscaneo('pax', PAX_SCAN_PROMPT)}
             ]}],
             generationConfig:{maxOutputTokens:500,temperature:0.1,thinkingConfig:{thinkingBudget:0}}
           })}
        );
        const json=await res.json();
        // Cualquier error del modelo (no solo 429/503) pasa al siguiente modelo antes de rendirse.
        if(json.error){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'No se pudo leer la imagen (revisa tu conexión).');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
    texto=texto.replace(/^```(?:json)?\s*|\s*```$/g,'').trim();
    let ex=null;
    try{ ex=JSON.parse(texto); }catch(e){
      const m=texto.match(/\{[\s\S]*\}/);
      if(m){ try{ ex=JSON.parse(m[0]); }catch(err){ window._traza && window._traza("ia-directos/texto", err); } }
    }
    if(!ex) throw new Error('La respuesta no vino en JSON válido, intenta con otra foto.');

    const dig=v=>{ const n=parseFloat(String(v==null?'':v).replace(/[^\d.]/g,'')); return (isFinite(n)&&n>0)?Math.round(n):null; };
    _dirPaxPendiente = {
      nombre: (ex.nombre||'').trim(),
      numCliente: (ex.numCliente||'').trim(),
      monto: dig(ex.montoRequerido),
      dias: dig(ex.diasAtraso),
      ultimoPagoMonto: dig(ex.ultimoPagoMonto),
      ultimoPagoFecha: (ex.ultimoPagoFecha||'').trim(),
      calidadContacto: (ex.calidadContacto||'').trim()
    };

    if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='Revisa antes de aplicar 👇'; }
    if(confirmEl){
      const p=_dirPaxPendiente;
      const resumen=[];
      if(p.nombre) resumen.push(p.nombre);
      if(p.monto) resumen.push('$'+p.monto);
      if(p.dias) resumen.push(p.dias+' días');
      const extra=[];
      if(p.numCliente) extra.push(`Número de cliente: ${p.numCliente}`);
      if(p.ultimoPagoMonto || p.ultimoPagoFecha) extra.push(`Último pago: ${p.ultimoPagoMonto?('$'+p.ultimoPagoMonto):''}${p.ultimoPagoFecha?(' el '+p.ultimoPagoFecha):''}`.trim());
      if(p.calidadContacto) extra.push(`Calidad de contacto (PAX): ${p.calidadContacto}`);
      confirmEl.innerHTML = `<div style="padding:10px 12px;border-radius:8px;border:2px solid var(--line);background:var(--bg);font-size:12px">
        <div style="margin-bottom:6px"><strong>Se leyó:</strong> ${resumen.length?resumen.join(' · '):'sin datos numéricos legibles'}</div>
        ${extra.map(l=>`<div style="color:var(--muted)">${l}</div>`).join('')}
        <div style="display:flex;gap:8px;margin-top:10px">
          <button type="button" class="btn btn-primary" style="flex:1" onclick="window.aplicarPaxDir()">✅ Aplicar</button>
          <button type="button" class="ia-btn" style="flex:1" onclick="window.descartarPaxDir()">✖ Descartar</button>
        </div>
      </div>`;
      confirmEl.style.display='block';
    }
  }catch(e){
    console.error('[ConvAU escanearPaxDir]', e);
    if(estadoEl){ estadoEl.style.color='var(--red)'; estadoEl.textContent='❌ '+(e.message||'Error al leer la imagen.'); }
  }finally{
    if(btn){ btn.disabled=false; btn.style.opacity='1'; }
  }
};

window.aplicarPaxDir = function(){
  const p=_dirPaxPendiente; if(!p) return;
  const elNombre=document.getElementById('dir-nombre');
  const elMonto=document.getElementById('dir-monto');
  const elDias=document.getElementById('dir-dias');
  const elDetalle=document.getElementById('dir-detalle');

  if(p.nombre && elNombre) elNombre.value=p.nombre;
  if(p.monto && elMonto) elMonto.value=String(p.monto);
  if(p.dias && elDias) elDias.value=String(p.dias);

  if(elDetalle){
    const esNotaPax = l => /^Número de cliente \(PAX\):/.test(l.trim()) || /^Último pago registrado en PAX:/.test(l.trim()) || /^Solución autorizada por PAX/.test(l.trim());
    const sinNotasPax = String(elDetalle.value||'').split('\n').filter(l=>!esNotaPax(l)).join('\n').trim();
    const notas=[];
    if(p.numCliente) notas.push(`Número de cliente (PAX): ${p.numCliente}`);
    // La solución autorizada entra TAL CUAL la leyó el escáner. No se
    // reescribe ni se resume aquí: lo que se cite al cliente tiene que
    // ser palabra por palabra lo que aprobó el dispositivo oficial.
    if(p.ofertaLiteral) notas.push(`Solución autorizada por PAX${p.solucionAutorizada?(' ('+p.solucionAutorizada+')'):''}: ${p.ofertaLiteral}`);
    if(p.ultimoPagoMonto || p.ultimoPagoFecha) notas.push(`Último pago registrado en PAX: ${p.ultimoPagoMonto?('$'+p.ultimoPagoMonto):''}${p.ultimoPagoFecha?(' el '+p.ultimoPagoFecha):''}`.trim());
    elDetalle.value = notas.length ? (sinNotasPax?sinNotasPax+'\n':'')+notas.join('\n') : sinNotasPax;
  }

  const infoEl=document.getElementById('dir-pax-info');
  if(infoEl){
    infoEl.textContent = p.calidadContacto
      ? `📍 Calidad de contacto en este domicilio, según PAX — solo referencia tuya, no se envía en el mensaje: ${p.calidadContacto}`
      : '';
  }

  const confirmEl=document.getElementById('dir-pax-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  const estadoEl=document.getElementById('dir-pax-estado');
  if(estadoEl){
    estadoEl.style.color='var(--green)';
    const partes=[];
    if(p.nombre) partes.push(p.nombre);
    if(p.monto) partes.push('$'+p.monto);
    if(p.dias) partes.push(p.dias+' días');
    estadoEl.textContent='✅ Aplicado'+(partes.length?': '+partes.join(' · '):'');
  }
  guardarContactoDesdeFormulario(_dirTelActual()); // ficha recuperable por teléfono
  window.dirTelefonoCambio();
  _dirPaxPendiente=null;
};

window.descartarPaxDir = function(){
  _dirPaxPendiente=null;
  const confirmEl=document.getElementById('dir-pax-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  const estadoEl=document.getElementById('dir-pax-estado');
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent=''; }
};


// ── ESCANEO Sistema Regional para Mensajes Directos (contactos que NO están en la base) ──
let _dirSistemaPendiente = null;

window.escanearSistemaDir = async function(inputEl){
  const file = inputEl.files && inputEl.files[0];
  inputEl.value='';
  if(!file) return;
  const btn=document.getElementById('dir-sistema-btn');
  const estadoEl=document.getElementById('dir-sistema-estado');
  const confirmEl=document.getElementById('dir-sistema-confirm');
  _dirSistemaPendiente=null;
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  if(btn){ btn.disabled=true; btn.style.opacity='0.5'; } // evita doble toque mientras lee
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='🔄 Leyendo pantalla…'; }

  try{
    const base64 = await new Promise((res,rej)=>{
      const r=new FileReader();
      r.onload=()=>res(String(r.result).split(',')[1]||'');
      r.onerror=()=>rej(new Error('No se pudo leer la imagen.'));
      r.readAsDataURL(file);
    });

    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const res=await fetch(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({
             modelo,
             contents:[{parts:[
               {inline_data:{mime_type:file.type||'image/jpeg', data:base64}},
               {text: await _promptEscaneo('sistema', SISTEMA_SCAN_PROMPT)}
             ]}],
             generationConfig:{maxOutputTokens:500,temperature:0.1,thinkingConfig:{thinkingBudget:0}}
           })}
        );
        const json=await res.json();
        // Cualquier error del modelo (no solo 429/503) pasa al siguiente modelo antes de rendirse.
        if(json.error){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'No se pudo leer la imagen (revisa tu conexión).');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
    texto=texto.replace(/^```(?:json)?\s*|\s*```$/g,'').trim();
    let ex=null;
    try{ ex=JSON.parse(texto); }catch(e){
      const m=texto.match(/\{[\s\S]*\}/);
      if(m){ try{ ex=JSON.parse(m[0]); }catch(err){ window._traza && window._traza("ia-directos/texto", err); } }
    }
    if(!ex) throw new Error('La respuesta no vino en JSON válido, intenta con otra foto.');

    const dig=v=>{ const n=parseFloat(String(v==null?'':v).replace(/[^\d.]/g,'')); return (isFinite(n)&&n>0)?Math.round(n):null; };
    const telDig=v=>{ const s=String(v==null?'':v).replace(/\D/g,''); return s||null; };
    const semanas=dig(ex.semanasAtraso);
    _dirSistemaPendiente = {
      nombre: (ex.nombre||'').trim(),
      telefono: telDig(ex.telefono),
      semanasAtraso: semanas,
      diasAtraso: semanas!=null ? semanas*7 : null, // conversión explícita: semanas → días
      saldoTotal: dig(ex.saldoTotal),
      pagoSugerido: dig(ex.pagoSugerido)
    };

    if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='Revisa antes de aplicar 👇'; }
    if(confirmEl){
      const p=_dirSistemaPendiente;
      const resumen=[];
      if(p.nombre) resumen.push(p.nombre);
      if(p.telefono) resumen.push(p.telefono);
      if(p.saldoTotal) resumen.push('Saldo $'+p.saldoTotal);
      const extra=[];
      if(p.semanasAtraso!=null) extra.push(`Periodo de atraso: ${p.semanasAtraso} semana(s) → se aplicarán ${p.diasAtraso} días`);
      if(p.pagoSugerido) extra.push(`Pago sugerido: $${p.pagoSugerido}`);
      confirmEl.innerHTML = `<div style="padding:10px 12px;border-radius:8px;border:2px solid var(--line);background:var(--bg);font-size:12px">
        <div style="margin-bottom:6px"><strong>Se leyó:</strong> ${resumen.length?resumen.join(' · '):'sin datos legibles'}</div>
        ${extra.map(l=>`<div style="color:var(--muted)">${l}</div>`).join('')}
        <div style="display:flex;gap:8px;margin-top:10px">
          <button type="button" class="btn btn-primary" style="flex:1" onclick="window.aplicarSistemaDir()">✅ Aplicar</button>
          <button type="button" class="ia-btn" style="flex:1" onclick="window.descartarSistemaDir()">✖ Descartar</button>
        </div>
      </div>`;
      confirmEl.style.display='block';
    }
  }catch(e){
    console.error('[ConvAU escanearSistemaDir]', e);
    if(estadoEl){ estadoEl.style.color='var(--red)'; estadoEl.textContent='❌ '+(e.message||'Error al leer la imagen.'); }
  }finally{
    if(btn){ btn.disabled=false; btn.style.opacity='1'; }
  }
};

window.aplicarSistemaDir = function(){
  const p=_dirSistemaPendiente; if(!p) return;
  const elNombre=document.getElementById('dir-nombre');
  const elTelefono=document.getElementById('dir-telefono');
  const elMonto=document.getElementById('dir-monto');   // Saldo Total, por decisión explícita
  const elDias=document.getElementById('dir-dias');     // semanas × 7
  const elDetalle=document.getElementById('dir-detalle');

  if(p.nombre && elNombre) elNombre.value=p.nombre;
  if(p.telefono && elTelefono) elTelefono.value=p.telefono;
  if(p.saldoTotal && elMonto) elMonto.value=String(p.saldoTotal);
  if(p.diasAtraso!=null && elDias) elDias.value=String(p.diasAtraso);

  if(elDetalle){
    const esNotaSistema = l => /^Pago sugerido para regularizar \(Sistema Regional\):/.test(l.trim());
    const sinNotasSistema = String(elDetalle.value||'').split('\n').filter(l=>!esNotaSistema(l)).join('\n').trim();
    const notas=[];
    if(p.pagoSugerido) notas.push(`Pago sugerido para regularizar (Sistema Regional): $${p.pagoSugerido} — este es el monto que SÍ O SÍ debe cubrir para regularizar, distinto del saldo total.`);
    elDetalle.value = notas.length ? (sinNotasSistema?sinNotasSistema+'\n':'')+notas.join('\n') : sinNotasSistema;
  }

  const confirmEl=document.getElementById('dir-sistema-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  const estadoEl=document.getElementById('dir-sistema-estado');
  if(estadoEl){
    estadoEl.style.color='var(--green)';
    const partes=[];
    if(p.nombre) partes.push(p.nombre);
    if(p.telefono) partes.push(p.telefono);
    if(p.saldoTotal) partes.push('Saldo $'+p.saldoTotal);
    estadoEl.textContent='✅ Aplicado'+(partes.length?': '+partes.join(' · '):'');
  }
  guardarContactoDesdeFormulario(_dirTelActual()); // ficha recuperable por teléfono
  window.dirTelefonoCambio();
  _dirSistemaPendiente=null;
};

window.descartarSistemaDir = function(){
  _dirSistemaPendiente=null;
  const confirmEl=document.getElementById('dir-sistema-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  const estadoEl=document.getElementById('dir-sistema-estado');
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent=''; }
};

// ═══════════════════════════════════════════════════════════════════════════
// LECTURA DE CONVERSACIÓN DE WHATSAPP POR CAPTURA DE PANTALLA
// ═══════════════════════════════════════════════════════════════════════════
// Mismo motor que los escaneos PAX/Sistema, distinta finalidad: en vez de precargar campos del
// formulario, escribe TURNOS en la memoria de conversación (iaHistorial). De ahí los consumen
// solos obtenerBloqueHistorialIA (contexto) y obtenerBloqueMisMensajesIA (anti-repetición).
//
// La app NO puede leer WhatsApp por su cuenta: es una PWA dentro del sandbox del navegador, sin
// acceso al contenido de otras apps. Angel toma la captura, la app la lee — mismo trato que PAX.
//
// LÍMITE OPERATIVO que el propio prompt refuerza: se captura el CHAT ABIERTO, nunca la lista de
// conversaciones. En la lista aparecen otros clientes y se colaría información ajena al expediente.
//
// Sin capture="environment" en el input del HTML: eso es lo que hace que Android abra la GALERÍA
// en vez de forzar la cámara. Con multiple, hasta 3 capturas por lectura, en una sola llamada.
const WA_SCAN_MAX_IMAGENES = 3;

let _dirChatPendiente = null;   // {clave, tel10, mensajes:[{quien,texto}]}

// Teléfono actual del formulario, normalizado a 10 dígitos. Es la llave del hilo.
function _dirTelActual(){
  const el=document.getElementById('dir-telefono');
  return el ? String(el.value||'').replace(/\D/g,'').slice(-10) : '';
}

window.importarChatDir = async function(inputEl){
  const files = Array.from((inputEl && inputEl.files) || []).slice(0, WA_SCAN_MAX_IMAGENES);
  if(inputEl) inputEl.value='';
  if(!files.length) return;

  const btn=document.getElementById('dir-chat-btn');
  const estadoEl=document.getElementById('dir-chat-estado');
  const confirmEl=document.getElementById('dir-chat-confirm');
  _dirChatPendiente=null;
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }

  // Ya NO se exige el teléfono por adelantado: bloquear antes de leer obligaba a teclear datos
  // para poder usar la lectura automática, que es justo lo contrario de automatizar. Si falta,
  // se pide en la tarjeta de confirmación, cuando ya hay algo concreto que guardar.

  if(btn){ btn.disabled=true; btn.style.opacity='0.5'; }
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent=`🔄 Leyendo ${files.length} captura(s)…`; }

  try{
    const imagenes=[];
    for(const f of files){
      const b64 = await new Promise((res,rej)=>{
        const r=new FileReader();
        r.onload=()=>res(String(r.result).split(',')[1]||'');
        r.onerror=()=>rej(new Error('No se pudo leer una de las imágenes.'));
        r.readAsDataURL(f);
      });
      imagenes.push({inline_data:{mime_type:f.type||'image/jpeg', data:b64}});
    }

    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const esGemini3 = modelo.startsWith('gemini-3');
        const genCfg = esGemini3
          ? {maxOutputTokens:2500,temperature:0.1,thinkingConfig:{thinkingLevel:'MINIMAL'}}
          : {maxOutputTokens:2500,temperature:0.1,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({
             modelo,
             contents:[{parts:[...imagenes, {text: await _promptEscaneo('chat', WA_SCAN_PROMPT)}]}],
             generationConfig:genCfg
           })}
        );
        const json=await res.json();
        if(json.error){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'No se pudo leer las capturas (revisa tu conexión).');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
    texto=texto.replace(/^```(?:json)?\s*|\s*```$/g,'').trim();
    let ex=null;
    try{ ex=JSON.parse(texto); }catch(e){
      const m=texto.match(/\{[\s\S]*\}/);
      if(m){ try{ ex=JSON.parse(m[0]); }catch(err){ window._traza && window._traza("ia-directos/texto", err); } }
    }
    if(!ex) throw new Error('La respuesta no vino en JSON válido, intenta con otra captura.');

    const mensajes=(Array.isArray(ex.mensajes)?ex.mensajes:[])
      .map(m=>({quien:(m&&m.quien==='gestor')?'gestor':'cliente', texto:String((m&&m.texto)||'').trim()}))
      .filter(m=>m.texto);
    if(!mensajes.length) throw new Error('No se leyó ningún mensaje. Asegúrate de capturar el chat abierto, no la lista de conversaciones.');

    _dirChatPendiente={mensajes, contacto:(ex.contacto||'').trim()};

    if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='Revisa antes de guardar 👇'; }
    if(confirmEl){
      const esc = t => String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      const filas = mensajes.map(m=>
        `<div style="margin-bottom:4px;color:${m.quien==='gestor'?'var(--ink)':'var(--muted)'}"><strong>${m.quien==='gestor'?'Tú':'Cliente'}:</strong> ${esc(m.texto.slice(0,140))}${m.texto.length>140?'…':''}</div>`
      ).join('');
      const telYa=_dirTelActual();
      const cont=_dirChatPendiente.contacto;
      confirmEl.innerHTML = `<div style="padding:10px 12px;border-radius:8px;border:2px solid var(--line);background:var(--bg);font-size:12px">
        <div style="margin-bottom:8px"><strong>Se leyeron ${mensajes.length} mensaje(s)</strong>${cont?` · chat con <strong>${esc(cont)}</strong>`:''}</div>
        <div style="max-height:190px;overflow:auto;padding-right:4px">${filas}</div>
        ${telYa.length===10 ? `<div style="margin-top:8px;color:var(--muted)">Se guardará en el ${telYa}.</div>`
          : `<div style="margin-top:10px">
               <div style="color:var(--amber);margin-bottom:6px">Falta el teléfono para guardar esta conversación:</div>
               <input type="tel" id="dir-chat-tel" inputmode="numeric" placeholder="10 dígitos" style="width:100%;padding:8px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:14px;font-family:'DM Mono',monospace;outline:none;box-sizing:border-box">
             </div>`}
        <div style="display:flex;gap:8px;margin-top:10px">
          <button type="button" class="btn btn-primary" style="flex:1" onclick="window.aplicarChatDir()">✅ Guardar</button>
          <button type="button" class="ia-btn" style="flex:1" onclick="window.descartarChatDir()">✖ Descartar</button>
        </div>
      </div>`;
      confirmEl.style.display='block';
    }
  }catch(e){
    console.error('[ConvAU importarChatDir]', e);
    if(estadoEl){ estadoEl.style.color='var(--red)'; estadoEl.textContent='❌ '+(e.message||'Error al leer las capturas.'); }
  }finally{
    if(btn){ btn.disabled=false; btn.style.opacity='1'; }
  }
};

window.aplicarChatDir = function(){
  const p=_dirChatPendiente; if(!p) return;
  const estadoEl=document.getElementById('dir-chat-estado');

  // El teléfono puede venir del formulario o del campo que se muestra en la tarjeta cuando faltaba.
  const campoTel=document.getElementById('dir-chat-tel');
  let tel10=_dirTelActual();
  if(tel10.length<10 && campoTel) tel10=String(campoTel.value||'').replace(/\D/g,'').slice(-10);
  if(tel10.length<10){
    if(estadoEl){ estadoEl.style.color='var(--red)'; estadoEl.textContent='❌ Falta el teléfono (10 dígitos) para guardar la conversación.'; }
    return;
  }
  const elTel=document.getElementById('dir-telefono');
  if(elTel && String(elTel.value||'').replace(/\D/g,'').slice(-10)!==tel10) elTel.value=tel10;

  const clave='tel:'+tel10;
  const agregados = importarTurnosHistorialIA(clave, p.mensajes);
  const omitidos = p.mensajes.length - agregados;

  // El nombre del encabezado del chat solo se usa si el campo está vacío: lo que Angel escribió
  // manda siempre sobre lo que leyó el OCR.
  const elNom=document.getElementById('dir-nombre');
  if(p.contacto && elNom && !String(elNom.value||'').trim()) elNom.value=p.contacto;
  guardarContactoIA(clave, {nombre:(elNom&&elNom.value)||p.contacto});

  _dirChatPendiente=null;
  const confirmEl=document.getElementById('dir-chat-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  if(estadoEl){
    estadoEl.style.color = agregados ? 'var(--green)' : 'var(--muted)';
    estadoEl.textContent = agregados
      ? `✅ ${agregados} mensaje(s) guardado(s)${omitidos?` · ${omitidos} ya estaba(n)`:''}`
      : 'Sin cambios: esos mensajes ya estaban guardados.';
  }
  window.renderHistorialDirInfo();
  prellenarDisparadorNegDir();   // deja listo "qué le respondo" con su último mensaje
};

window.descartarChatDir = function(){
  _dirChatPendiente=null;
  const confirmEl=document.getElementById('dir-chat-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  const estadoEl=document.getElementById('dir-chat-estado');
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent=''; }
};

// Indicador de cuánto contexto hay guardado para el teléfono que está en el formulario.
// Se repinta al teclear el teléfono (oninput en el HTML) y tras cada import/envío/borrado.
// Prellena el disparador de negociación con el último mensaje del cliente que ya está guardado.
// Nunca pisa lo que Angel haya escrito: solo actúa si el campo está vacío.
function prellenarDisparadorNegDir(){
  const el=document.getElementById('dir-neg-input'); if(!el) return;
  if(String(el.value||'').trim()) return;
  const tel10=_dirTelActual(); if(tel10.length<10) return;
  const ultimo=ultimoMensajeClienteIA('tel:'+tel10);
  if(ultimo) el.value=ultimo;
}

// ── Búsqueda en la base de clientes por teléfono ──
// Mensajes Directos es para gente FUERA de la base, pero los teléfonos se cruzan: es normal
// escanear un chat de alguien que sí está dado de alta. Cuando eso pasa, la base tiene datos
// reales y le ganan a lo último que se tecleó a mano.
function buscarClienteDB(tel10){
  if(!tel10 || tel10.length<10) return null;
  const DB=window.DB||{};
  for(const k of Object.keys(DB)){
    const c=DB[k];
    if(!c || !c.telefono) continue;
    if(String(c.telefono).replace(/\D/g,'').slice(-10)===tel10) return {k, c};
  }
  return null;
}

// Ficha del cliente encontrado en la base. Deliberadamente NO toca el campo de monto:
// calcularSaldoConvenioIA devuelve (pagos restantes × cuota), o sea el SALDO TOTAL del convenio,
// que no es lo mismo que el MONTO EN ATRASO — que es como el prompt declara ese campo al modelo.
// Meterlo automático produciría mensajes que le afirman al deudor un atraso que no tiene.
// Por eso el saldo se ofrece con un botón, etiquetado por lo que realmente es.
window.renderClienteDBDir = function(){
  const el=document.getElementById('dir-cliente-db'); if(!el) return;
  const hit=buscarClienteDB(_dirTelActual());
  if(!hit){ el.style.display='none'; el.innerHTML=''; return; }
  const c=hit.c;
  const saldo=calcularSaldoConvenioIA(c);
  const datos=[];
  if(c.diaPago) datos.push(`paga los ${c.diaPago}`);
  if(c.cuotaSemanal>0) datos.push(`cuota $${Number(c.cuotaSemanal).toLocaleString('es-MX')}`);
  if(c.tipo) datos.push(c.tipo);
  el.innerHTML = `<div style="padding:9px 12px;border-radius:8px;border:2px solid var(--green);background:var(--bg);font-size:12px">
    <div><strong>📇 Está en tu base:</strong> ${String(c.nombre||'').replace(/</g,'&lt;')}</div>
    ${datos.length?`<div style="color:var(--muted);margin-top:2px">${datos.join(' · ')}</div>`:''}
    ${saldo>0?`<div style="margin-top:8px"><button type="button" class="ia-btn" style="font-size:11px;padding:5px 10px" onclick="window.usarSaldoConvenioDir(${saldo})">Usar $${saldo.toLocaleString('es-MX')} como monto</button>
      <div style="color:var(--muted);margin-top:4px;font-size:11px">Es el saldo total que le resta del convenio, no su atraso. Si necesitas el atraso, tómalo del PAX.</div></div>`:''}
  </div>`;
  el.style.display='block';
};
window.usarSaldoConvenioDir = function(saldo){
  const el=document.getElementById('dir-monto'); if(!el) return;
  el.value=String(saldo);
  guardarContactoDesdeFormulario(_dirTelActual());
  window.renderHistorialDirInfo(['monto']);
};

// Recupera la ficha del contacto guardada para ese número. Regla: solo rellena campos VACÍOS,
// jamás sobrescribe. Devuelve qué campos repuso, para poder decirlo en pantalla — un
// autorrelleno silencioso que mete un nombre equivocado es peor que teclearlo.
function autorrellenarDesdeTelefono(){
  const tel10=_dirTelActual(); if(tel10.length<10) return [];
  // Prioridad: base de clientes > ficha guardada. Del cliente solo se toma el NOMBRE — las
  // cifras nunca se rellenan solas (ver comentario de renderClienteDBDir).
  const puestos=[];
  const hit=buscarClienteDB(tel10);
  if(hit && hit.c.nombre){
    const elN=document.getElementById('dir-nombre');
    if(elN && !String(elN.value||'').trim()){ elN.value=hit.c.nombre; puestos.push('nombre (de tu base)'); }
  }
  const d=leerContactoIA('tel:'+tel10); if(!d) return puestos;
  const par=[['dir-nombre','nombre'],['dir-monto','monto'],['dir-dias','dias']];
  for(const [id,campo] of par){
    const el=document.getElementById(id);
    if(el && !String(el.value||'').trim() && d[campo]){ el.value=d[campo]; puestos.push(campo); }
  }
  return puestos;
}

// Guarda lo que hay ahora en el formulario bajo ese número, para que la próxima vez se recupere.
function guardarContactoDesdeFormulario(tel10){
  if(!tel10 || tel10.length<10) return;
  const val=id=>{ const el=document.getElementById(id); return el?String(el.value||'').trim():''; };
  guardarContactoIA('tel:'+tel10, {nombre:val('dir-nombre'), monto:val('dir-monto'), dias:val('dir-dias')});
}

// Único punto de entrada al teclear el teléfono: recupera contacto, prellena el disparador y
// repinta el indicador. Se llama desde oninput del campo, así que corre en cada tecla — por eso
// todo lo de adentro es barato y no sobrescribe nada.
window.dirTelefonoCambio = function(){
  const puestos=autorrellenarDesdeTelefono();
  prellenarDisparadorNegDir();
  window.renderClienteDBDir();
  window.renderHistorialDirInfo(puestos);
};

window.renderHistorialDirInfo = function(puestos){
  const el=document.getElementById('dir-historial-info'); if(!el) return;
  const tel10=_dirTelActual();
  if(tel10.length<10){ el.textContent='💬 Escribe el teléfono: si ya hay conversación guardada, se recuperan sus datos.'; return; }
  const n=contarTurnosHistorialIA('tel:'+tel10);
  const d=leerContactoIA('tel:'+tel10);
  const partes=[];
  if(n>0) partes.push(`💬 ${n} mensaje(s) de contexto guardados`);
  else partes.push('💬 Sin conversación guardada para este número');
  if(d && d.nombre) partes.push(`👤 ${d.nombre}`);
  if(Array.isArray(puestos) && puestos.length) partes.push(`✅ recuperado: ${puestos.join(', ')}`);
  el.textContent=partes.join(' · ');
};

window.borrarHistorialDir = function(){
  const tel10=_dirTelActual();
  if(tel10.length<10){ return; }
  borrarHistorialIA('tel:'+tel10);
  borrarContactoIA('tel:'+tel10);
  window.renderHistorialDirInfo();
  const estadoEl=document.getElementById('dir-chat-estado');
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='Historial de este número borrado.'; setTimeout(()=>{ if(estadoEl) estadoEl.textContent=''; },2500); }
};


// ── Estado y render del Panel v2 (Mensajes Directos) ──
// presion:'suave' a propósito. 'media' y 'alta' traen consecOn:true, así que el default anterior
// inyectaba consecuencias legales en TODO mensaje sin que nadie las pidiera — y eso desplazaba a
// la persuasión. 'suave' las prohíbe y exige registro cálido y de aliado. Para un caso que sí
// amerite el empujón, Angel sube a media o alta a mano; eso debe ser la excepción, no el default.
const V2D_DEF = { escena:'puerta', resultado:'pago', relacion:'deudor', presion:'suave' };
let V2D = {...V2D_DEF};
function renderPanelDir2(){
  try{
  const cont=document.getElementById('dir2-panel'); if(!cont) return;
  cont.innerHTML =
    _v2Lbl('¿Qué está pasando? (la escena)')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${ESCENAS_DIR2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.escena?' active':''}" onclick="window.v2dSet('escena','${o.v}')">${o.l}</button>`).join('')}</div>`+
    _v2Lbl('¿Qué buscas con este mensaje?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${RESULTADOS_DIR2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.resultado?' active':''}" onclick="window.v2dSet('resultado','${o.v}')">${o.l}</button>`).join('')}</div>`+
    _v2Lbl('¿Quién es?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${RELACIONES_DIR2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.relacion?' active':''}" onclick="window.v2dSet('relacion','${o.v}')">${o.l}</button>`).join('')}</div>`+
    _v2Lbl('Presión')+`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">${PRESIONES_V2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.presion?' active':''}" onclick="window.v2dSet('presion','${o.v}')">${o.l}</button>`).join('')}</div>`+
    `<div style="font-size:11px;color:var(--muted);margin-bottom:8px">Panel v2 · diseño nuevo: la ESCENA reemplaza al motivo, el RESULTADO define el cierre, y la presión decide tono y advertencias. De arriba solo se usan: nombre, teléfono, monto/semanas (PAX), detalle y extensión.</div>`;
  camposRestaurar();   // el panel se re-pinta a cada chip; sin esto se pierde lo tecleado arriba
  }catch(e){ console.error('[ConvAU renderPanelDir2]', e); }
}
window.v2dSet = function(k,v){ V2D[k]=v; renderPanelDir2(); };

// aplicarPanelUI extendido: el mismo toggle global conmuta los tres paneles.
// Registrado como extensión (no reasignación directa: en ESM real aplicarPanelUI es un
// import de solo lectura desde ia-shared.js, quien es su dueño). Mismo comportamiento que
// el monkey-patch original: la base corre primero, luego esta extensión.
const _MD_KNOB_IDS=['dir-motivo-chips','dir-tono-chips','dir-solucion-chips','dir-consecuencias-check','dir-lineas-custom'];
registerPanelUIExtension(function(){
  const n1=document.getElementById('ia-neg1-panel'), n2=document.getElementById('ia-neg2-panel');
  if(n1) n1.style.display=_iaPanelV2?'none':'';
  if(n2) n2.style.display=_iaPanelV2?'':'none';
  if(_iaPanelV2 && n2) renderPanelNeg2();
  const d2=document.getElementById('dir2-panel');
  if(d2) d2.style.display=_iaPanelV2?'':'none';
  if(_iaPanelV2 && d2) renderPanelDir2();
  for(const id of _MD_KNOB_IDS){
    const el=document.getElementById(id); if(!el) continue;
    const objetivos=[el];
    const prev=el.previousElementSibling;
    if(prev && prev.tagName==='LABEL') objetivos.push(prev);
    for(const t of objetivos){
      if(_iaPanelV2){ if(t.dataset._disp===undefined) t.dataset._disp=t.style.display||''; t.style.display='none'; }
      else if(t.dataset._disp!==undefined){ t.style.display=t.dataset._disp; }
    }
  }
});

// ── Motivos, pools de persuasión, generador principal y envío ──
let _dirMotivo = 'estoy_domicilio';
function renderDirMotivoChips(){
  const cont=document.getElementById('dir-motivo-chips');
  if(!cont) return;
  cont.innerHTML = MOTIVOS_DIR.map(m=>
    `<button type="button" class="ia-tono-chip${m.v===_dirMotivo?' active':''}" onclick="window.setDirMotivo('${m.v}')">${m.l}</button>`
  ).join('');
}
window.setDirMotivo = function(v){
  _dirMotivo=v;
  renderDirMotivoChips();
  const consecCheck=document.getElementById('dir-consecuencias-check');
  if(consecCheck) consecCheck.style.display = 'block';
};
renderDirMotivoChips();

let _dirTono = 'formal';
function renderDirTonoChips(){
  const cont=document.getElementById('dir-tono-chips');
  if(!cont) return;
  cont.innerHTML = TONOS_IA.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_dirTono?' active':''}" onclick="window.setDirTono('${t.v}')">${t.l}</button>`
  ).join('');
}
window.setDirTono = function(v){ _dirTono=v; renderDirTonoChips(); };
renderDirTonoChips();

let _dirExtension = 'normal';
function renderDirExtensionChips(){
  const cont=document.getElementById('dir-extension-chips');
  if(!cont) return;
  cont.innerHTML = EXTENSIONES_IA.map(e=>
    `<button type="button" class="ia-tono-chip${e.v===_dirExtension?' active':''}" onclick="window.setDirExtension('${e.v}')">${e.l}</button>`
  ).join('');
}
window.setDirExtension = function(v){
  _dirExtension=v;
  const li=document.getElementById('dir-lineas-custom'); if(li) li.value='';
  renderDirExtensionChips();
};
renderDirExtensionChips();

let _dirSolucion = 'auto';
function renderDirSolucionChips(){
  const cont=document.getElementById('dir-solucion-chips');
  if(!cont) return;
  cont.innerHTML = SOLUCIONES_IA.map(s=>
    `<button type="button" class="ia-tono-chip${s.v===_dirSolucion?' active':''}" onclick="window.setDirSolucion('${s.v}')">${s.l}</button>`
  ).join('');
}
window.setDirSolucion = function(v){ _dirSolucion=v; renderDirSolucionChips(); };
renderDirSolucionChips();

// Consecuencias (moratorios, buró, acciones legales): OFF por default. El objetivo declarado
// es generar confianza, no miedo — las advertencias apuntan hacia atrás ("esto te puede pasar")
// mientras los argumentos apuntan hacia adelante ("esto ganas"), y lo primero resta confianza
// en un gestor que busca sonar como aliado. Se deja disponible como casilla para el caso puntual
// que sí amerite ese empujón, nunca como parte automática del tono persuasivo.
let _dirIncluirConsecuencias = false;
function renderDirConsecuenciasCheck(){
  const cont=document.getElementById('dir-consecuencias-check');
  if(!cont) return;
  cont.innerHTML = `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ink2);cursor:pointer;user-select:none">
    <input type="checkbox" id="dir-consecuencias-checkbox" ${_dirIncluirConsecuencias?'checked':''} onchange="window.setDirIncluirConsecuencias(this.checked)" style="width:15px;height:15px;accent-color:#ff5a1f;cursor:pointer">
    Incluir advertencias (moratorios, buró, acciones legales)
  </label>`;
}
window.setDirIncluirConsecuencias = function(checked){ _dirIncluirConsecuencias = checked; };
renderDirConsecuenciasCheck();



window.generarMensajeDirecto = async function(){
  const nombre=campoTexto('dir-nombre').trim();
  const telefono=campoTexto('dir-telefono').trim();
  const detalle=campoTexto('dir-detalle').trim();
  const msgEl=document.getElementById('dir-msg'); if(msgEl) msgEl.textContent='';

  if(!nombre){ window._iaAvisar('Escribe el nombre de la persona.'); return; }
  if(!telefono || telefono.replace(/\D/g,'').length<10){ window._iaAvisar('Escribe un teléfono válido (10 dígitos).'); return; }

  const btn=document.getElementById('dir-generar-btn');
  let motivoObj=MOTIVOS_DIR.find(m=>m.v===_dirMotivo) || MOTIVOS_DIR[0];
  let tonoObj=TONOS_IA.find(t=>t.v===_dirTono) || TONOS_IA[0];
  let solucionObj=SOLUCIONES_IA.find(s=>s.v===_dirSolucion) || SOLUCIONES_IA[0];
  // Variante rotativa persuasiva por alternativa (exclusiva de Mensajes Directos). Cae a la
  // instrucción base de SOLUCIONES_IA si por algún motivo no hay variantes para ese valor.
  let alternativaInstr = obtenerAlternativaDir(_dirSolucion) || solucionObj.instr;

  const lineasCustom=campoNum('dir-lineas-custom');
  let extensionInstr;
  if(lineasCustom && lineasCustom>0){
    extensionInstr=`El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom===1?'':'s'} (ni más ni menos).`;
  } else {
    const extObj=EXTENSIONES_IA.find(e=>e.v===_dirExtension);
    extensionInstr=`El mensaje debe tener ${extObj ? extObj.instr : '4 a 6 líneas'}.`;
  }

  const nombreGestor=(localStorage.getItem('nombreGestor')||'').trim();
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // Monto y días de atraso: opcionales y disponibles para cualquier motivo. Solo se pasan
  // al modelo si el usuario los llenó (a mano o por el escaneo PAX). Nunca se inventan ni se calculan.
  const montoManual=leerNumeroManualIA('dir-monto');   // lector robusto: "1,500"/"$800" → número
  const diasManual=leerNumeroManualIA('dir-dias');
  const datosAdicionales=[];
  if(montoManual && montoManual>0) datosAdicionales.push(`monto_en_atraso: ${Math.round(montoManual)}`);
  if(diasManual && diasManual>0) datosAdicionales.push(`dias_de_atraso: ${diasManual}`);
  const bloqueDatosAdicionales = datosAdicionales.length ? `\n[DATOS ADICIONALES]\n${datosAdicionales.join('\n')}` : '';

  // Persuasión/negociación: mismos argumentos de convencimiento ya verificados que usa el
  // generador ligado a cliente (obtenerArgumentosIA no depende de etapa). Las consecuencias
  // ahora son opcionales (casilla, off por default): el objetivo declarado es generar confianza,
  // no miedo, así que solo se incluyen si el usuario las activa a propósito para este mensaje.
  const bloqueArgumentos = obtenerArgumentosIA();
  // Toda la herramienta es de negociación/convencimiento: todos los clientes son deudores y en
  // todos se busca que quieran pagar. El motivo solo aporta CONTEXTO (por qué se contacta), no
  // decide si el mensaje negocia — siempre negocia.
  let bloqueConsecuencias = (_dirIncluirConsecuencias) ? obtenerConsecuenciasIA('seguimiento') : '';
  // ═ PANEL v2: Presión decide tono+advertencias; alternativa fija en abono (abridor universal);
  //   Relación adapta el mensaje cuando el destinatario es aval/obligado solidario ═
  const anguloDir = obtenerAnguloDir();
  // Munición persuasiva: manejo de objeciones, beneficios reales y técnica de cierre (todo legal).
  const bloqueObjeciones = obtenerObjecionesDir(_iaPanelV2?V2D.resultado:'pago');
  const bloqueBeneficios = obtenerBeneficiosDir(!!bloqueConsecuencias);
  let bloqueCierre = obtenerCierreDir();
  const estiloAperturaD = estiloAleatorioIA(APERTURAS_ESTILO_IA);
  const aperturaV2 = estiloAleatorioIA(APERTURAS_DIR_V2); // forma obligatoria y rotativa, solo v2
  const bloqueVariedadD = bloqueVariedadIA('dir');
  // Anti-repetición para contactos de campo recurrentes, con clave por teléfono (no hay
  // cliente en DB). Reusa los helpers genéricos de la ficha.
  const _dirTel10 = telefono.replace(/\D/g,'').slice(-10);
  const bloqueNoRepetirDir = obtenerBloqueNoRepetirIA('dir:'+_dirTel10, 'directo');
  // Memoria de conversación por número (misma llave que la ficha de cliente, ver claveHistorialIA):
  // el ida-y-vuelta real da coherencia, y los mensajes ya enviados se prohíben como fórmulas quemadas.
  guardarContactoDesdeFormulario(_dirTel10); // lo capturado queda recuperable por teléfono
  const _claveHistDir = 'tel:'+_dirTel10;
  const bloqueHistorialDir = obtenerBloqueHistorialIA(_claveHistDir);
  const bloqueMisMensajesDir = obtenerBloqueMisMensajesIA(_claveHistDir);
  // Esqueleto estructural: varía el ORDEN de las ideas entre generaciones (el few-shot marca
  // registro y tono, pero tiende a clonar también la estructura; esto lo contrarresta).
  const esqueletoDir = ESQUELETOS_DIR[Math.floor(Math.random()*ESQUELETOS_DIR.length)];

  let bloqueDestinatario='';
  if(_iaPanelV2){
    // ═ PANEL v2 REAL: la ESCENA reemplaza al motivo, el RESULTADO define el cierre ═
    const esc=ESCENAS_DIR2.find(x=>x.v===V2D.escena)||ESCENAS_DIR2[0];
    motivoObj={v:'escena-'+esc.v, l:esc.l, instr:esc.instr};
    const res=RESULTADOS_DIR2.find(x=>x.v===V2D.resultado)||RESULTADOS_DIR2[0];
    bloqueCierre=res.cierre;
    const pres=PRESIONES_V2.find(x=>x.v===V2D.presion)||PRESIONES_V2[1];
    tonoObj={v:'presion-'+pres.v, l:pres.l, instr:pres.tono};
    if(V2D.resultado==='pago'){
      solucionObj=SOLUCIONES_IA.find(x=>x.v==='abono')||solucionObj;
      alternativaInstr=obtenerAlternativaDir('abono')||solucionObj.instr;
    } else {
      // "que conteste" / "agendar": sin oferta central de dinero — el cierre del RESULTADO manda
      solucionObj=SOLUCIONES_IA[0]; alternativaInstr='';
    }
    bloqueConsecuencias = pres.consecOn ? obtenerConsecuenciasIA('seguimiento') : '';
    const extObjD=EXTENSIONES_IA.find(e=>e.v===_dirExtension);
    extensionInstr=`El mensaje debe tener ${extObjD?extObjD.instr:'4 a 6 líneas'}.`; // v2 ignora líneas custom (oculto)
    if(V2D.relacion==='aval'){
      bloqueDestinatario = BLOQUE_AVAL_DIR;
    }
  }

  const systemPrompt = _iaPanelV2
    ? construirSystemPromptDirV2({nombre, nombreGestor, firmaTelLinea, escenaInstr:motivoObj.instr, bloqueDestinatario, detalle, bloqueDatosPax:(datosAdicionales.length?('[DATOS DEL PAX]\n'+datosAdicionales.join('\n')):''), cierreResultado:bloqueCierre, presionTono:tonoObj.instr, bloqueConsecuencias, extensionInstr, esqueleto:esqueletoDir, estiloApertura:aperturaV2, bloqueVariedad:bloqueVariedadD, bloqueNoRepetir:bloqueNoRepetirDir, bloqueHistorial:bloqueHistorialDir, bloqueMisMensajes:bloqueMisMensajesDir, objetivo:(_iaPanelV2?V2D.resultado:'pago'), anguloDir, bloqueObjeciones, bloqueBeneficios})
    : `[ROL] Eres ${nombreGestor?('"'+nombreGestor+'"'):'un gestor'} de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca, redactando UN SOLO mensaje de WhatsApp en español, listo para enviar, dirigido a ${nombre}. No eres una IA ni te presentas como tal: eres el gestor.

[INTENCIÓN QUE DEBE TRANSMITIR TODO EL MENSAJE, SIN EXCEPCIÓN] El fin de este mensaje es que la persona confíe en ti como su gestor y sienta que tu intención es ayudarla a resolver, no molestarla, presionarla ni exigirle. Suena a una persona real que está de su lado, con calidez y respeto, en cualquier motivo — nunca a un aviso frío, a un cobrador hostil ni a un trámite automatizado. Esta intención manda por encima de cualquier otra instrucción de tono o técnica que venga después.
CRÍTICO — DEMUÉSTRALA, NO LA ENUNCIES: esta intención se transmite por CÓMO redactas (ofreciendo opciones, preguntando qué le acomoda, reconociendo su situación), NUNCA declarándola con frases hechas. Está TERMINANTEMENTE PROHIBIDO escribir enunciados de intención como "mi intención no es incomodarle/molestarle", "no busco presionarle", "quiero ayudarle a resolver esto juntos", "de la forma más tranquila posible" o cualquier variante parecida. Si el mensaje explica que quieres ayudar en vez de simplemente ayudar, está mal redactado. El cliente debe DEDUCIR tu buena intención por el trato, no leerla escrita.

[LÍMITES INQUEBRANTABLES]
- Trata a la persona de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- NUNCA menciones montos, cantidades, cifras o saldos salvo que se te den explícitamente en [DATOS ADICIONALES]; si no se dieron, no los menciones ni los inventes.
- No inventes datos, fechas ni hechos que no se te dieron. Cíñete solo al motivo, el detalle y los datos adicionales proporcionados.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- No amenaces ni insinúes consecuencias fuera de las listadas en [CONSECUENCIAS PERMITIDAS] (si se incluyen), y solo si el motivo tiene que ver con el pago.

${bloqueHoyIA()}

${bloqueHistorialDir ? bloqueHistorialDir+'\nSi el historial muestra que ya hubo contacto, NO vuelvas a presentarte como si fuera la primera vez ni repitas una oferta ya hecha como si fuera nueva: continúa la conversación donde se quedó.\n\n' : ''}[MOTIVO DEL MENSAJE] ${motivoObj.instr}
${detalle ? '\n[DETALLE ADICIONAL PROPORCIONADO POR EL USUARIO]\n'+detalle : ''}${bloqueDatosAdicionales}
${bloqueDatosAdicionales ? '\nSi hay [DATOS ADICIONALES] arriba (monto o semanas de atraso), incorpóralos con naturalidad donde encaje con el motivo (el monto como moneda mexicana, ej. 1050 → $1,050); nunca los inventes si no están.\n' : ''}
${detalle && /pago sugerido para regularizar/i.test(detalle) ? '\n[REGLA SOBRE MONTOS] Si el DETALLE menciona un "pago sugerido para regularizar", ESE es el monto que debes pedir en el mensaje como lo que la persona necesita cubrir para regularizar su cuenta — no el monto en atraso/saldo total de [DATOS ADICIONALES], que es solo la deuda completa de referencia y NO es lo que se le exige ahorita. Nunca mezcles ni sumes ambas cifras ni las presentes como si fueran lo mismo.\n' : ''}

${bloqueDestinatario ? bloqueDestinatario+'\n\n' : ''}[OBJETIVO] Toda esta herramienta es de negociación: el cliente es un deudor y el fin del mensaje es que QUIERA resolver su cuenta contigo porque confía en ti, no que ceda por miedo. Cualquiera que sea el motivo de contacto, encamínalo a ponerse al corriente y ofrécele una salida fácil: que indique cuánto puede abonar hoy o que se comunique para verlo. Nunca todo-o-nada.

[TÉCNICA DE NEGOCIACIÓN] Aplica estas ideas, sin nombrarlas ni sonar a técnica:
- Usa preguntas calibradas y abiertas ("¿qué tanto le acomoda cubrir hoy?", "¿cuándo le queda mejor para resolverlo?") en vez de preguntas cerradas de sí/no que invitan a un "no" fácil.
- Cuando encaje, etiqueta la situación sin asumir la causa exacta (ej. "entiendo que a veces se complica juntar todo de una vez") antes de pedir la acción — nunca suena acusatorio ni condescendiente.
- Nunca plantees todo o nada: dale al menos dos caminos entre los que pueda elegir.
- Pide un compromiso pequeño y concreto hoy (una respuesta, un abono parcial) en vez de exigir la solución completa de una vez.
- Suena a conversación entre dos personas, nunca a aviso ni formato: sin viñetas ni listas dentro del mensaje final.

${bloqueBeneficios}

${bloqueObjeciones}

[CÓMO CERRAR] ${bloqueCierre}
- Esta forma de cerrar MANDA sobre la de los ejemplos. Si el cierre que te toca no pide una cantidad, NO la pidas: preguntar "¿cuánto puede abonar?" es la respuesta más difícil de dar que existe, y por eso muchos prefieren no contestar nada.

${bloqueConsecuencias ? bloqueConsecuencias+'\n\n' : ''}${bloqueArgumentos}

[REGLAS DE FORMATO]
- Abre saludando a ${nombre} por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ''} de Controla Mx, gestor de su cuenta con Banco Azteca. El saludo y la presentación van SIEMPRE primero.
- Menciona de forma natural que es sobre su cuenta con Banco Azteca.
- Cierra con firma "Controla Mx | Gestor asignado".
${firmaTelLinea ? '- Línea nueva justo después de la firma, con exactamente: '+firmaTelLinea : ''}

[INSTRUCCIÓN DE REDACCIÓN]
- TONO Y REGISTRO: ${tonoObj.instr}
- APERTURA: ${estiloAperturaD} (la presentación obligatoria de las REGLAS DE FORMATO se teje siguiendo esto).
- LONGITUD: ${extensionInstr} Esta longitud MANDA sobre la de los ejemplos: los ejemplos previos solo muestran registro y estructura, NO su extensión — si aquí se pide detallado, desarrolla las ideas y no te quedes en un mensaje corto como algún ejemplo.
- ÁNGULO: ${anguloDir} (define en qué se apoya el mensaje, no su registro — el registro lo manda el TONO de arriba).${solucionObj.instr ? '\n- ALTERNATIVA A OFRECER: '+alternativaInstr+' El gestor eligió esta alternativa a propósito. Exprésala de forma CLARA y RECONOCIBLE — que al leer el mensaje se entienda que le estás ofreciendo justo esa opción, con una frase dedicada a ella, no diluida en un genérico tipo "ponernos al corriente" o "revisar esto juntos". Intégrala con calidez, sin exigir ni sonar a presión.' : ''}
- Trata a la persona de USTED en todo el mensaje. Escribe como lo haría el gestor en el momento, no como plantilla. Está prohibido usar estas fórmulas, que delatan un texto automatizado: "Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente", "Mi intención no es incomodarle/molestarle", "No busco presionarle", "resolver esto juntos", "de la forma más tranquila posible".

[EJEMPLO DE LO QUE NO DEBES HACER] Este mensaje está MAL porque enuncia la intención en vez de demostrarla, y suena a plantilla: "Estimado cliente, mi intención no es incomodarle, sino buscar la manera de que podamos resolver esto juntos de la forma más tranquila posible. Quedo a la espera de su respuesta." No escribas nada con ese estilo.
${bloqueNoRepetirDir ? '\n'+bloqueNoRepetirDir+'\n' : ''}${bloqueMisMensajesDir ? '\n'+bloqueMisMensajesDir+'\n' : ''}
[ESTRUCTURA DE ESTE MENSAJE] Sigue este orden de ideas: ${esqueletoDir}. (El contenido de cada parte lo mandan el MOTIVO, la ALTERNATIVA y los LÍMITES; el saludo siempre abre y el cierre siempre pide la acción.)

${bloqueVariedadD ? bloqueVariedadD+'\n\n' : ''}[VERIFICACIÓN ANTES DE ENTREGAR] Antes de dar el mensaje final, revísalo mentalmente y corrige si hace falta: (1) ¿demuestra la buena intención con una pregunta u opción concreta, en vez de declararla? (2) ¿evita TODAS las fórmulas prohibidas? (3) ¿trata de usted, suena a persona real y no a plantilla? (4) ¿respeta los límites de montos y de no mencionar terceros? (5) ¿encamina al cliente a resolver su cuenta, no solo a coordinar una cita?${solucionObj.instr ? ' (6) ¿se lee con claridad la alternativa que se pidió ofrecer, con una frase propia, y no diluida en un genérico?' : ''} Solo entrega cuando ${solucionObj.instr ? 'las seis' : 'las cinco'} se cumplan.

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá la persona. Sin introducciones, sin notas al pie, sin markdown y sin comillas envolviendo el texto. Empieza directo con el saludo.`;

  // Turno real del usuario, en el mismo formato que los ejemplos few-shot, para que el modelo
  // continúe el patrón. Incluye extensión y alternativa explícitas (igual que los ejemplos) para
  // que esos parámetros manden y no se clonen de un ejemplo. Los datos concretos (nombre, monto,
  // detalle) ya van en el system prompt; aquí solo se resume el caso para anclar la imitación.
  const extLabelCaso = (lineasCustom && lineasCustom>0) ? `exactamente ${lineasCustom} líneas` : (EXTENSIONES_IA.find(e=>e.v===_dirExtension)||{}).l || 'normal';
  const altLabelCaso = (_dirSolucion!=='auto') ? (SOLUCIONES_IA.find(s=>s.v===_dirSolucion)||{}).l : 'automático';
  const resumenCaso = `Genera el mensaje. (motivo: ${motivoObj.l.replace(/^[^\s]+\s/,'')}; tono ${tonoObj.v}; extensión: ${extLabelCaso}; alternativa: ${String(altLabelCaso).replace(/^[^\s]+\s/,'')}; cliente: ${nombre}${nombreGestor?'; gestor: '+nombreGestor:''})`;
  const turnosFewShot = construirTurnosFewShotDir(resumenCaso);

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    // ── SERVIDOR PRIMERO, TELÉFONO COMO RESPALDO ──────────────────
    // Mismo camino que la ficha, el panel de envío y negociación. Solo
    // para el panel v2: el camino v1 arma su prompt con una plantilla
    // propia que no vive en ia-nucleo-dir.js.
    //
    // Este es el único de los cuatro que manda `contents` de varios
    // turnos en vez de un bloque de datos: los ejemplos few-shot van
    // como conversación, y recortarlos a un turno le quitaría al modelo
    // lo que le enseña el registro.
    let data=null, lastErr=null, viaServidor=false;
    if(_iaPanelV2){
      try{
        const ctrl=new AbortController();
        const reloj=setTimeout(()=>ctrl.abort(), 12000);
        const resS=await fetch(ARMAR_PROMPT_URL, {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
          body: JSON.stringify({
            tipo:'directo',
            cliente:{},
            opciones:{
              nombre, nombreGestor, firmaTel:firmaTelLinea,
              escena:V2D.escena, resultado:V2D.resultado,
              relacion:V2D.relacion, presion:V2D.presion,
              extension:_dirExtension, detalle,
              monto:montoManual, dias:diasManual
            },
            memoria:{
              noRepetir:bloqueNoRepetirDir, variedad:bloqueVariedadD,
              historial:bloqueHistorialDir, misMensajes:bloqueMisMensajesDir
            }
          })
        });
        clearTimeout(reloj);
        const js=await resS.json();
        if(js && js.gemini && !js.gemini.error){ data=js.gemini; viaServidor=true; }
        else if(js && js.gemini && js.gemini.error) lastErr=js.gemini.error;
        else if(js && js.error) lastErr=js.error;
      }catch(e){
        lastErr={message:'servidor: '+String((e && e.message) || e)};
      }
    }

    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    for(const modelo of (data ? [] : MODELOS)){
      try{
        const esGemini3 = modelo.startsWith('gemini-3');
        const genCfg = esGemini3
          ? {maxOutputTokens:2000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}}
          : {maxOutputTokens:1200,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:turnosFewShot, generationConfig:genCfg})}
        );
        const json=await res.json();
        if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    let texto=(data.candidates?.[0]?.content?.parts||[])
      .filter(p=>p && typeof p.text==='string' && !p.thought)
      .map(p=>p.text).join('').trim();
    texto=texto.replace(/^["'“]|["'”]$/g,'').trim();
    if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');
    const cortado = data.candidates?.[0]?.finishReason === 'MAX_TOKENS';

    guardarPrevMsgIA('dir:'+_dirTel10, 'directo', texto); // memoria anti-repetición por teléfono
    variedadRegistrarIA('dir', texto);
    // Guardrail (ia-guardrail.js) — modo reporte: no bloquea, solo anota.
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    const _rev = await revisarYCorregirIA(texto, {contexto:'directos', permitirCifras:(montoManual>0),
                                       cifrasEsperadas:cifrasAutorizadasIA(montoManual)}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:systemPrompt, contents:turnosFewShot,
                       genCfg:{maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}},
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    const dbgDir=document.getElementById('dir-debug-linea');
    if(dbgDir) dbgDir.textContent = `${gr.resumen} · ${BUILD_IA} · ${viaServidor?'servidor':'teléfono'}${_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):''} · ${_iaPanelV2?('panel v2 · '+V2D.escena+'→'+V2D.resultado+' · '+(V2D.relacion==='aval'?'AVAL · ':'')+V2D.presion+' · '):''}manual leído: ${montoManual>0?'$'+montoManual:'—'} · días: ${diasManual>0?diasManual:'—'}`;
    document.getElementById('dir-preview').value=texto;
    document.getElementById('dir-resultado').style.display='block';
    if(msgEl){
      if(cortado){ msgEl.style.color='var(--amber)'; msgEl.textContent='⚠️ El mensaje pudo cortarse. Revísalo o vuelve a generar.'; }
      else { msgEl.textContent=''; }
    }
  }catch(e){
    console.error(e);
    window._iaAvisar('❌ No se pudo generar el mensaje: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

// ── Limpieza del formulario de Mensajes Directos tras enviar ──
// Exclusiva de este panel; no toca limpiarForm (protegida, es del form de clientes de la base).
// Resetea texto, chips en memoria (con su re-render) y cualquier escaneo pendiente sin aplicar.
window.limpiarFormDirecto = function(){
  const campos = ['dir-nombre','dir-telefono','dir-monto','dir-dias','dir-detalle','dir-lineas-custom'];
  for(const id of campos){ const el=document.getElementById(id); if(el) el.value=''; }

  const preview=document.getElementById('dir-preview'); if(preview) preview.value='';
  const resultado=document.getElementById('dir-resultado'); if(resultado) resultado.style.display='none';
  const dbgDir=document.getElementById('dir-debug-linea'); if(dbgDir) dbgDir.textContent='';

  // Chips y checkbox de vuelta a su valor por default, con re-render para reflejarlo en pantalla.
  _dirMotivo='estoy_domicilio'; renderDirMotivoChips();
  _dirTono='formal'; renderDirTonoChips();
  _dirExtension='normal'; renderDirExtensionChips();
  _dirSolucion='auto'; renderDirSolucionChips();
  _dirIncluirConsecuencias=false; renderDirConsecuenciasCheck();

  // Escaneos pendientes sin aplicar y sus tarjetas de confirmación/estado.
  _dirPaxPendiente=null;
  const paxConfirm=document.getElementById('dir-pax-confirm'); if(paxConfirm){ paxConfirm.style.display='none'; paxConfirm.innerHTML=''; }
  const paxEstado=document.getElementById('dir-pax-estado'); if(paxEstado) paxEstado.textContent='';
  const paxInfo=document.getElementById('dir-pax-info'); if(paxInfo) paxInfo.textContent='';

  _dirSistemaPendiente=null;
  const sistemaConfirm=document.getElementById('dir-sistema-confirm'); if(sistemaConfirm){ sistemaConfirm.style.display='none'; sistemaConfirm.innerHTML=''; }
  const sistemaEstado=document.getElementById('dir-sistema-estado'); if(sistemaEstado) sistemaEstado.textContent='';

  // Lectura de conversación: solo se descarta lo PENDIENTE sin guardar. Lo ya guardado en
  // iaHistorial se conserva a propósito — es la memoria del número, no del formulario.
  _dirChatPendiente=null;
  const chatConfirm=document.getElementById('dir-chat-confirm'); if(chatConfirm){ chatConfirm.style.display='none'; chatConfirm.innerHTML=''; }
  const chatEstado=document.getElementById('dir-chat-estado'); if(chatEstado) chatEstado.textContent='';
  const cliDb=document.getElementById('dir-cliente-db'); if(cliDb){ cliDb.style.display='none'; cliDb.innerHTML=''; }

  // Sección de negociación: se limpia junto con el resto porque el formulario ya cambió de
  // persona (limpiarFormDirecto corre tras enviar el mensaje de apertura y vaciar el teléfono).
  for(const id of ['dir-neg-input','dir-neg-preview']){ const el=document.getElementById(id); if(el) el.value=''; }
  const negRes=document.getElementById('dir-neg-resultado'); if(negRes) negRes.style.display='none';
  const negDbg=document.getElementById('dir-neg-debug-linea'); if(negDbg) negDbg.textContent='';
  const negMsg=document.getElementById('dir-neg-msg'); if(negMsg) negMsg.textContent='';
  _dirNegExtension='normal'; renderDirNegExtensionChips();
  _dirNegIncluirMonto=false; renderDirNegMontoCheck();

  window.renderHistorialDirInfo();
  // El almacén también: si no, lo borrado en pantalla reaparece al
  // siguiente render y el mensaje del SIGUIENTE contacto sale con los
  // datos del anterior.
  camposLimpiar('dir-');
};

window.enviarMensajeDirecto = function(){
  const texto=(document.getElementById('dir-preview').value||'').trim();
  const msgEl=document.getElementById('dir-msg');
  if(!texto){ window._iaAvisar('No hay mensaje para enviar.'); return; }
  const telRaw=campoTexto('dir-telefono').trim();
  const tel=telRaw.replace(/\D/g,'');
  if(tel.length<10){ window._iaAvisar('Escribe un teléfono válido (10 dígitos).'); return; }
  window.abrirWhatsAppTexto(tel, texto);
  // El turno se registra ANTES de limpiar: limpiarFormDirecto borra el teléfono, que es la llave.
  agregarTurnoHistorialIA('tel:'+tel.slice(-10), 'gestor', texto);
  window.limpiarFormDirecto();
  if(msgEl){ msgEl.style.color='var(--green)'; msgEl.textContent='✅ Abierto en WhatsApp. Formulario limpio para el siguiente.'; setTimeout(()=>{ if(msgEl) msgEl.textContent=''; },3000); }
};


// ═══════════════════════════════════════════════════════════════════════════
// NEGOCIACIÓN EN MENSAJES DIRECTOS — "qué le respondo"
// ═══════════════════════════════════════════════════════════════════════════
// Hueco que cerraba: la negociación de la ficha exige un cliente en la base (arranca con
// DB[_wk] y sin eso no corre), y el Asistente de respuesta de Ajustes es otra herramienta
// —refuta con respaldo legal, no negocia—. Un contacto de campo que contesta con una excusa
// no tenía dónde atenderse.
//
// CERO DUPLICACIÓN, A PROPÓSITO: reutiliza construirSystemPromptNegV2 y el triaje de
// ia-negociacion.js tal cual. Lo que se habría duplicado son los guardarraíles legales
// (triaje A/B/C, prohibición de tuteo, veto a terceros, esfuerzo-no-resultado); dos copias
// derivan con el tiempo y aquí derivar es riesgo de cumplimiento.
//
// Diferencias inevitables frente a la ficha, todas por no haber registro del cliente:
//   · sin perfil de pago (calidadPago necesita historial) → se omite, el prompt lo tolera vacío
//   · sin bloque de avance (pagos cubiertos) → se omite igual
//   · sin saldo calculado del convenio → las cifras salen SOLO del campo manual o del PAX
// Sí conserva lo esencial: triaje obligatorio, menú de alternativas, few-shot, anti-repetición
// y la memoria de conversación del número (incluida la importada por captura).
let _dirNegExtension = 'normal';
let _dirNegIncluirMonto = false;   // por defecto sin cifras: aquí no hay saldo confiable que citar

function renderDirNegExtensionChips(){
  const c=document.getElementById('dir-neg-extension-chips'); if(!c) return;
  c.innerHTML = EXTENSIONES_NEGOCIACION_IA.map(o=>
    `<button type="button" class="ia-tono-chip${o.v===_dirNegExtension?' active':''}" onclick="window.setDirNegExtension('${o.v}')">${o.l}</button>`
  ).join('');
}
window.setDirNegExtension = function(v){ _dirNegExtension=v; renderDirNegExtensionChips(); };

function renderDirNegMontoCheck(){
  const c=document.getElementById('dir-neg-monto-check'); if(!c) return;
  c.innerHTML = `<label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted);cursor:pointer">
    <input type="checkbox" ${_dirNegIncluirMonto?'checked':''} onchange="window.setDirNegIncluirMonto(this.checked)" style="width:16px;height:16px;accent-color:var(--blue)">
    Incluir el monto que capturaste arriba (si está vacío, no se envía cifra alguna)</label>`;
}
window.setDirNegIncluirMonto = function(v){ _dirNegIncluirMonto=!!v; };

// Datos mínimos del contacto. Sin numero_cliente, gestor ni teléfonos: este mensaje continúa una
// conversación donde eso ya se dio, y pasárselo al modelo lo invita a repetirlo (tic de bot).

window.generarNegociacionDirecto = async function(){
  const nombre=campoTexto('dir-nombre').trim();
  const telefono=campoTexto('dir-telefono').trim();
  let dijo=campoTexto('dir-neg-input').trim();
  const msgEl=document.getElementById('dir-neg-msg'); if(msgEl) msgEl.textContent='';

  if(!nombre){ window._iaAvisar('Escribe el nombre de la persona.'); return; }
  const tel10=telefono.replace(/\D/g,'').slice(-10);
  if(tel10.length<10){ window._iaAvisar('Escribe un teléfono válido (10 dígitos).'); return; }
  // Último recurso antes de molestar a Angel: si el campo quedó vacío pero hay conversación
  // guardada de ese número, el disparador es lo último que dijo la persona.
  if(!dijo){
    dijo=ultimoMensajeClienteIA('tel:'+tel10);
    const el=document.getElementById('dir-neg-input'); if(el && dijo) el.value=dijo;
  }
  if(!dijo){ window._iaAvisar('No hay nada que responder: escanea la conversación o pega lo que te contestó.'); return; }

  const btn=document.getElementById('dir-neg-generar-btn');
  const clave='tel:'+tel10;
  guardarContactoDesdeFormulario(tel10);

  // Cifras: solo lo capturado a mano o por escaneo PAX. Nunca calculadas — no hay convenio.
  const montoNum=leerNumeroManualIA('dir-monto');
  const incluirMonto=_dirNegIncluirMonto && montoNum>0;

  const extObj=EXTENSIONES_NEGOCIACION_IA.find(e=>e.v===_dirNegExtension)||EXTENSIONES_NEGOCIACION_IA[0];
  const extensionInstr=`El mensaje debe tener ${extObj.instr}.`;

  // Historial ANTES de registrar el turno de este mensaje, para no meterlo en su propio contexto.
  const bloqueHistorial=obtenerBloqueHistorialIA(clave);
  agregarTurnoHistorialIA(clave, 'cliente', dijo);
  window.renderHistorialDirInfo();

  const systemPrompt = construirSystemPromptNegV2({
    bloqueSituacion: construirBloqueExcusaNegociacionIA(dijo),   // triaje obligatorio A/B/C
    bloqueSalida: construirBloqueAlternativasNegociacionIA(),
    perfilPago: '',        // sin registro en la base no hay calidadPago que calibrar
    bloqueAvance: '',      // sin historial de pagos no hay avance real que argumentar
    bloqueNoRepetir: obtenerBloqueNoRepetirIA('dir:'+tel10, 'negociacion'),
    bloqueVariedad: bloqueVariedadIA('neg'),
    esqueleto: ESQUELETOS_NEG_IA[Math.floor(Math.random()*ESQUELETOS_NEG_IA.length)],
    estiloApertura: estiloAleatorioIA(APERTURAS_ESTILO_NEG),
    estiloCierre: estiloAleatorioIA(CIERRES_ESTILO_NEG),
    extensionInstr,
    incluirMonto,
    rama: null,            // el triaje lo resuelve el modelo: aquí no hay panel v2 que lo fije
    bloqueFewShot: obtenerEjemploFewShotNegociacionIA(),
    bloqueHistorial,
    bloqueHoy: bloqueHoyIA()
  });
  const userPrompt = construirBloqueDatosNegDir(nombre, montoNum, incluirMonto);
  console.log('[ConvAU IA/negdir] systemPrompt:\n'+systemPrompt); console.log('[ConvAU IA/negdir] userPrompt:\n'+userPrompt);

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    // ── SERVIDOR PRIMERO, TELÉFONO COMO RESPALDO ──────────────────
    // Aquí no hay panel v1 que distinguir: la negociación directa
    // siempre arma el mismo prompt, así que va siempre por servidor con
    // el respaldo de abajo.
    let data=null, lastErr=null, modeloUsado='', viaServidor=false;
    try{
      const ctrl=new AbortController();
      const reloj=setTimeout(()=>ctrl.abort(), 12000);
      const resS=await fetch(ARMAR_PROMPT_URL, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
        body: JSON.stringify({
          tipo:'negociacionDirecta',
          cliente:{},
          opciones:{ nombre, dijo, extension:_dirNegExtension, incluirMonto, monto:montoNum },
          memoria:{
            noRepetir:obtenerBloqueNoRepetirIA('dir:'+tel10, 'negociacion'),
            variedad:bloqueVariedadIA('neg'),
            historial:bloqueHistorial
          }
        })
      });
      clearTimeout(reloj);
      const js=await resS.json();
      if(js && js.gemini && !js.gemini.error){ data=js.gemini; viaServidor=true; modeloUsado='servidor'; }
      else if(js && js.gemini && js.gemini.error) lastErr=js.gemini.error;
      else if(js && js.error) lastErr=js.error;
    }catch(e){
      lastErr={message:'servidor: '+String((e && e.message) || e)};
    }

    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    for(const modelo of (data ? [] : MODELOS)){
      try{
        const esGemini3=modelo.startsWith('gemini-3');
        const genCfg = esGemini3
          ? {maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}}
          : {maxOutputTokens:1200,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{role:'user',parts:[{text:userPrompt}]}], generationConfig:genCfg})}
        );
        const json=await res.json();
        if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
        data=json; modeloUsado=modelo; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    let texto=(data.candidates?.[0]?.content?.parts||[])
      .filter(p=>p && typeof p.text==='string' && !p.thought)
      .map(p=>p.text).join('').trim();
    texto=texto.replace(/^["'“]|["'”]$/g,'').trim();
    if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');

    guardarPrevMsgIA('dir:'+tel10, 'negociacion', texto);
    variedadRegistrarIA('neg', texto);
    // Guardrail (ia-guardrail.js) — modo reporte.
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    const _rev = await revisarYCorregirIA(texto, {contexto:'negociacion', permitirCifras:incluirMonto}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:systemPrompt, contents:[{parts:[{text:userPrompt}]}],
                       genCfg:{maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}},
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    const dbg=document.getElementById('dir-neg-debug-linea');
    if(dbg) dbg.textContent = `${gr.resumen} · ${BUILD_IA} · negociación directa${_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):''} · ${modeloUsado.replace('-preview','')} · ${incluirMonto?('monto $'+Math.round(montoNum)):'SIN cifras'} · historial: ${contarTurnosHistorialIA(clave)} turno(s)`;
    document.getElementById('dir-neg-preview').value=texto;
    document.getElementById('dir-neg-resultado').style.display='block';
    if(msgEl && data.candidates?.[0]?.finishReason==='MAX_TOKENS'){
      msgEl.style.color='var(--amber)'; msgEl.textContent='⚠️ El mensaje pudo cortarse. Revísalo o vuelve a generar.';
    }
  }catch(e){
    console.error('[ConvAU generarNegociacionDirecto]', e);
    window._iaAvisar('❌ No se pudo generar la respuesta: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.enviarNegociacionDirecto = function(){
  const texto=(document.getElementById('dir-neg-preview').value||'').trim();
  const msgEl=document.getElementById('dir-neg-msg');
  if(!texto){ window._iaAvisar('No hay mensaje para enviar.'); return; }
  const tel=(document.getElementById('dir-telefono').value||'').replace(/\D/g,'');
  if(tel.length<10){ window._iaAvisar('Escribe un teléfono válido (10 dígitos).'); return; }
  window.abrirWhatsAppTexto(tel, texto);
  agregarTurnoHistorialIA('tel:'+tel.slice(-10), 'gestor', texto);
  window.renderHistorialDirInfo();
  // A diferencia del generador de arriba, NO se limpia el formulario: la negociación es un
  // ida-y-vuelta y lo normal es volver a usarlo con la siguiente respuesta de la misma persona.
  const inp=document.getElementById('dir-neg-input'); if(inp) inp.value='';
  if(msgEl){ msgEl.style.color='var(--green)'; msgEl.textContent='✅ Abierto en WhatsApp. Pega su siguiente respuesta cuando conteste.'; setTimeout(()=>{ if(msgEl) msgEl.textContent=''; },3500); }
};

setTimeout(function(){
  try{ renderDirNegExtensionChips(); renderDirNegMontoCheck(); }
  catch(e){ console.error('[ConvAU init neg dir]', e); }
},0);
