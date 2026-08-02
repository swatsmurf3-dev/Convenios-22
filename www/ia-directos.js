// ═══════════════════════════════════════════════════════════════
// ia-directos.js — "Mensajes Directos" (panel "Ajustes")
// Mensajes de WhatsApp a contactos de campo ad-hoc, NO ligados a un cliente de la base.
// Incluye escaneo por foto de PAX y del Sistema Regional para precargar datos.
// window.generarMensajeDirecto (maneja v1 y v2 en una sola función, vía _iaPanelV2)
// window.enviarMensajeDirecto / window.limpiarFormDirecto
// CRÍTICO: prohibidas frases de enunciación de intención ("mi intención no es incomodarle").
// ES module. No depende de DB/_wk (Mensajes Directos no usa la base de clientes).
// ═══════════════════════════════════════════════════════════════

import { _iaPanelV2, registerPanelUIExtension } from './ia-shared.js';
import { validarSalidaIA } from './ia-guardrail.js';
import {
  BUILD_IA, TONOS_IA, SOLUCIONES_IA, EXTENSIONES_IA, ANGULOS_IA, GEMINI_KEY_WA,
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
import { renderPanelNeg2, construirSystemPromptNegV2, construirBloqueExcusaNegociacionIA,
         construirBloqueAlternativasNegociacionIA, obtenerEjemploFewShotNegociacionIA,
         EXTENSIONES_NEGOCIACION_IA, ESQUELETOS_NEG_IA } from './ia-negociacion.js';

// ── Escaneo por foto: PAX y Sistema Regional (exclusivo de este panel) ──
// ── Prompt de escaneo PAX, compartido con Mensajes Directos (ver escanearPaxDir más abajo) ──
const PAX_SCAN_PROMPT = `Esta imagen es una foto de la pantalla de un celular mostrando la app PAX, pantalla "Resumen del cliente", que usa un gestor de cobranza en campo. Puede tener reflejos, brillo o estar tomada en ángulo — lee a través de eso.

Extrae ÚNICAMENTE estos datos, tal como aparecen literalmente en la pantalla. Sin inventar, sin calcular, sin redondear:
- nombre: el nombre completo en negritas, arriba.
- numCliente: el número de cliente (formato tipo "01-01-08624-83242").
- montoRequerido: el número junto a la palabra "Requerido" (solo dígitos, sin $ ni comas).
- diasAtraso: el número junto a "días de atraso" (solo dígitos).
- ultimoPagoMonto: el número junto a "Último pago" (solo dígitos).
- ultimoPagoFecha: la fecha junto a "Último pago", tal como aparece (ej. "04 jul. 2026").
- calidadContacto: el texto de la etiqueta junto a la ubicación (ej. "Contacto alto", "Contacto medio", "Contacto bajo").

Si un campo no aparece o no se alcanza a leer, usa null — NUNCA lo adivines.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"nombre":null,"numCliente":null,"montoRequerido":null,"diasAtraso":null,"ultimoPagoMonto":null,"ultimoPagoFecha":null,"calidadContacto":null}`;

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
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({
             contents:[{parts:[
               {inline_data:{mime_type:file.type||'image/jpeg', data:base64}},
               {text:PAX_SCAN_PROMPT}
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
      if(m){ try{ ex=JSON.parse(m[0]); }catch(e2){} }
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
    const esNotaPax = l => /^Número de cliente \(PAX\):/.test(l.trim()) || /^Último pago registrado en PAX:/.test(l.trim());
    const sinNotasPax = String(elDetalle.value||'').split('\n').filter(l=>!esNotaPax(l)).join('\n').trim();
    const notas=[];
    if(p.numCliente) notas.push(`Número de cliente (PAX): ${p.numCliente}`);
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

// ── Prompt de escaneo Sistema Regional, exclusivo de Mensajes Directos ──
// Bloque totalmente independiente del escaneo PAX de arriba: pantalla distinta, campos
// distintos, y su propio estado pendiente/confirmar/aplicar para no pisar nada del flujo PAX.
const SISTEMA_SCAN_PROMPT = `Esta imagen es una foto de la pantalla de un celular o monitor mostrando el "Sistema Regional de Cobranza y Préstamo", en la sección "Información del Cliente", que usa un gestor de cobranza. Puede tener reflejos, brillo, estar tomada en ángulo, o mostrar varias ventanas — lee solo la ficha del cliente y no lo demás. Puede venir cortada o con otras cosas alrededor (barra de tareas, otras pestañas, objetos del escritorio): ignora todo eso.

Extrae ÚNICAMENTE estos datos, tal como aparecen literalmente en la pantalla. Sin inventar, sin calcular, sin redondear:
- nombre: el nombre completo del cliente, en la sección "Datos del Cliente".
- telefono: el número de "Teléfono Celular" (solo dígitos, sin espacios ni guiones).
- semanasAtraso: el número junto a "Periodo Atraso" en el historial de pedidos (solo dígitos; ese número está en semanas, no en días).
- saldoTotal: el número junto a "Saldo Total" (solo dígitos, sin $ ni comas).
- pagoSugerido: el número junto a "Pago Sugerido" (solo dígitos, sin $ ni comas; si aparece una bonificación aparte, ignórala y toma solo el monto del pago).

Si un campo no aparece o no se alcanza a leer, usa null — NUNCA lo adivines.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"nombre":null,"telefono":null,"semanasAtraso":null,"saldoTotal":null,"pagoSugerido":null}`;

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
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({
             contents:[{parts:[
               {inline_data:{mime_type:file.type||'image/jpeg', data:base64}},
               {text:SISTEMA_SCAN_PROMPT}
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
      if(m){ try{ ex=JSON.parse(m[0]); }catch(e2){} }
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
const WA_SCAN_PROMPT = `Estas imágenes son capturas de pantalla de UNA conversación de WhatsApp entre un gestor de cobranza y una persona que tiene un crédito. Si hay varias, van en orden cronológico: la primera es la más antigua.

CÓMO SABER QUIÉN ESCRIBIÓ CADA MENSAJE:
- Burbujas alineadas a la DERECHA (fondo verde o coloreado, con palomitas de enviado/entregado/leído): son del GESTOR. Usa "gestor".
- Burbujas alineadas a la IZQUIERDA (fondo gris o blanco, sin palomitas): son de la PERSONA. Usa "cliente".
La alineación manda sobre cualquier otra pista. Si de plano no puedes determinar el lado de una burbuja, omite esa burbuja.

REGLAS ESTRICTAS:
- Transcribe el texto TAL CUAL, sin corregir ortografía, sin resumir, sin traducir y sin completar lo que no alcanzas a leer.
- Devuelve los mensajes en orden cronológico: de arriba hacia abajo dentro de cada imagen, y de la primera imagen a la última.
- Si una burbuja está cortada por el borde de la imagen y no se lee completa, OMÍTELA por completo.
- Ignora horas, fechas, separadores de día, nombre del contacto, barra de estado, teclado, botones y cualquier elemento de interfaz.
- Ignora lo que no sea texto: fotos, audios, stickers, ubicaciones, documentos, llamadas y "Se eliminó este mensaje".
- Si una imagen NO es una conversación de WhatsApp (por ejemplo la lista de chats, otra app o una foto cualquiera), ignórala por completo.
- NUNCA inventes, deduzcas ni completes mensajes. Si no hay nada legible, devuelve la lista vacía.

ADEMÁS, en "contacto": el nombre que aparece en el encabezado del chat (arriba, junto a la foto). Si ahí solo hay un número de teléfono, o no se alcanza a leer, usa null. NUNCA inventes un nombre.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"contacto":null,"mensajes":[{"quien":"cliente","texto":"..."},{"quien":"gestor","texto":"..."}]}`;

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
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({
             contents:[{parts:[...imagenes, {text:WA_SCAN_PROMPT}]}],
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
      if(m){ try{ ex=JSON.parse(m[0]); }catch(e2){} }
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
// ═══ MENSAJES DIRECTOS v2 — opciones nuevas (Relación y Presión); datos compartidos con v1 ═══
// La escena: qué acaba de pasar EN LA CALLE. Reemplaza a los motivos de v1. Cada instr
// respeta los límites: sin terceros, sin acusar de esconderse/ignorar, puerta digna siempre.
const ESCENAS_DIR2 = [
  {v:'puerta', l:'🚪 Estoy en su puerta y no abren',
   instr:'El gestor está EN ESTE MOMENTO en el domicilio de la persona y nadie atiende. Puede afirmarlo como hecho, sin dramatizar ni insinuar que se esconden. El mensaje aprovecha la inmediatez: sigue ahí o en la zona un rato más, y resolver ahora mismo es lo más fácil para ambos.'},
  {v:'evito', l:'🏃 No fue posible que me atendiera',
   instr:'El gestor acudió y la persona no pudo o no quiso atenderle. PROHIBIDO el reproche o insinuar que lo evitó: normaliza con dignidad ("sé que a veces no es buen momento") y ofrece una vía cómoda de resolver por este medio o agendar, dejándole una salida digna.'},
  {v:'nocontesta', l:'📵 No contesta llamadas',
   instr:'El gestor ha intentado localizarle por teléfono sin éxito. PROHIBIDO acusarle de ignorar llamadas o mensajes: plantéalo neutro ("no he logrado localizarle") y facilita responder por escrito, que es más cómodo para muchos.'},
  {v:'primero', l:'🆕 Primer contacto',
   instr:'Es la PRIMERA vez que el gestor escribe a esta persona: no lo conoce y no esperaba el mensaje. Di quién eres y por qué le escribes de forma clara pero BREVE — una sola vez, sin credenciales de más. La confianza en un primer contacto no la da presentarse bien, la da que el mensaje se sienta escrito por una persona que quiere resolverle: dedica el espacio a eso, no a la presentación.'},
  {v:'acuerdo', l:'📆 Seguimiento a un acuerdo',
   instr:'Hubo un acuerdo previo con esta persona (fecha, pago o llamada; el detalle puede venir abajo) y el gestor da seguimiento. Referencia el acuerdo con neutralidad ("quedamos en", "lo acordado"), sin acusar de incumplir; si el acuerdo era un pago y no se reflejó, SIEMPRE abre la puerta del comprobante antes de pedir nada.'},
  {v:'otra', l:'✍️ Otro (usar detalle)',
   instr:'El motivo del contacto viene descrito en el detalle proporcionado por el usuario. Constrúyelo alrededor de eso, con los mismos límites de siempre.'}
];
// El resultado que se busca con ESTE mensaje: define el cierre y qué se pide (y qué NO).
const RESULTADOS_DIR2 = [
  {v:'pago', l:'💰 Pago/abono hoy',
   cierre:'Cierra pidiendo un compromiso concreto para HOY: qué cantidad puede abonar y a qué hora o por qué medio. Ofrece el abono parcial como puerta de entrada — cualquier cantidad sirve para empezar.'},
  {v:'conteste', l:'📞 Que me conteste',
   cierre:'Cierra pidiendo ÚNICAMENTE una respuesta fácil (un sí, una hora, un "aquí ando"). En este mensaje NO exijas cantidades ni pago inmediato: el objetivo es que responda — pedir dinero aquí lo espanta. Puedes mencionar de pasada que hay opciones cómodas para resolver, sin desarrollarlas.'},
  {v:'agendar', l:'📍 Agendar visita/hora',
   cierre:'Cierra proponiendo concretar una hora o momento específico para verse o llamarse (ofrece tú dos opciones de horario para que solo elija). No pidas dinero en este mensaje: el objetivo es amarrar el encuentro.'}
];
const RELACIONES_DIR2 = [
  {v:'deudor', l:'👤 Deudor'},
  {v:'aval',   l:'🤝 Aval / Obligado solidario'}
];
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
const MOTIVOS_DIR = [
  {v:'estoy_domicilio', l:'🏠 Estoy en su domicilio',       instr:'Contexto: acabas de pasar a su domicilio y no lo encontraste. Úsalo como apertura cálida (le avisas que estuviste ahí), pero el fin del mensaje es que quiera resolver su cuenta contigo: encamínalo a ponerse al corriente y ofrécele la salida más fácil para hacerlo hoy o coordinar cómo.'},
  {v:'ya_no_vive',       l:'🚪 Ya no vive en el domicilio',  instr:'Contexto: en el domicilio te dijeron que ya no vive ahí (no lo afirmes como hecho). Pídele con calidez que confirme su domicilio actual, y aprovecha el contacto para encaminarlo a resolver su cuenta: hazle ver que quieres ayudarle a ponerse al corriente y ofrécele cómo.'},
  {v:'no_localizado',    l:'🔍 No pude ubicar el domicilio', instr:'Contexto: no pudiste localizar su domicilio. Pídele que confirme su dirección o mande ubicación, y usa el contacto para encaminarlo a resolver su cuenta con la salida más cómoda para él.'},
  {v:'atendio_otro',     l:'🤝 Me atendió otra persona',     instr:'Contexto: en el domicilio atendió alguien más, no él. LÍMITE ESTRICTO: no reveles a terceros que tiene una deuda ni menciones cobranza en lo que pueda leer un tercero. El mensaje va dirigido a ÉL directamente: pídele que se comunique contigo y, ya hablándole a él, encamínalo con calidez a resolver su cuenta y ofrécele la salida más fácil.'},
  {v:'nadie_atendio',    l:'⏰ Nadie atendió',                instr:'Contexto: tocaste en su domicilio y nadie atendió. Úsalo como apertura (le avisas que pasaste), y encamina el mensaje a que quiera resolver su cuenta contigo: ofrécele ponerse al corriente hoy con la opción más cómoda, o coordinar cómo hacerlo.'},
  {v:'confirmar_dom',    l:'✅ Confirmar domicilio actual',   instr:'Contexto: necesitas que confirme o actualice su domicilio. Pídeselo con amabilidad y aprovecha el contacto para encaminarlo a resolver su cuenta, ofreciéndole la salida más fácil para ponerse al corriente.'},
  {v:'seguimiento_dir',  l:'🔁 Seguimiento — sin respuesta',  instr:'Contexto: pasó tiempo desde el último contacto sin respuesta. No lo acuses de no pagar; retómalo en tono de seguimiento y encamínalo con calidez a resolver su cuenta, mostrando disposición a ayudarle y ofreciéndole cómo ponerse al corriente hoy.'},
  {v:'recordatorio',     l:'📅 Recordatorio de pago pendiente', instr:'Contexto: su cuenta sigue con atraso y le recuerdas para resolver. Encamínalo directo a ponerse al corriente hoy con la salida más cómoda para él. (Si hay [DATOS ADICIONALES] con monto/semanas, ya se te indica arriba cómo usarlos.)'},
  {v:'otro',             l:'✏️ Otro (usar detalle)',          instr:'Contexto: usa el detalle proporcionado por el usuario para el propósito del mensaje. Aun así, como es un cliente con cuenta pendiente, encamínalo con calidez a resolver su cuenta y ofrécele la salida más fácil, salvo que el detalle indique explícitamente otra cosa.'}
];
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

// Ángulos de negociación — rotan en cada generación para que el mensaje no suene siempre igual.
// A diferencia de ANGULOS_IA (que referencia cuota/día de pago del cliente en DB), estos son
// genéricos porque Mensajes Directos no tiene esos datos. Todos apuntan a sonar como aliado
// que ayuda a encontrar la salida, nunca como quien viene a exigir o presionar.
// ── ÁNGULOS — en qué se apoya el mensaje ──
// Reescritos sobre evidencia publicada de cobranza, no sobre folclore de
// ventas. Fuentes principales: Dewies et al. (2022), ensayo de campo en
// Rotterdam con 3,330 deudores, y Holzmeister et al. (2022), 76,000
// clientes de una agencia de cobranza europea.
//
// Lo que esa evidencia respalda y aquí se usa:
//  · Bajo estrechez económica, quien debe rara vez puede pagar completo:
//    el objetivo útil del mensaje es que CONTACTE, no que pague hoy.
//  · Quien debe se ve a sí mismo como de un bando distinto al del
//    acreedor, y eso encarece mentalmente responder. Disolver ese "ellos
//    y nosotros" es de las adaptaciones con más efecto.
//  · Reducir el esfuerzo de responder (a quién, cuándo, con qué a la
//    mano) mueve más que agregar razones para pagar.
//
// Lo que la misma evidencia DESACONSEJA y por eso no vas a encontrar
// aquí: comparaciones con otros clientes ("la mayoría ya se puso al
// corriente"). En el ensayo de 76,000 personas, los nudges de norma
// social y de disuasión no solo no funcionaron: rindieron PEOR que la
// carta original de la agencia.
const ANGULOS_DIR = [
  'Apóyate sobre todo en bajar el costo de contestar: que responder sea lo más fácil del día, no un trámite que hay que preparar.',
  'Apóyate sobre todo en borrar la distancia de "usted allá, yo acá": háblale como quien ya está de su lado del problema. DEMUÉSTRALO con la forma de tratarlo, jamás con la palabra "juntos" ni frases de equipo.',
  'Apóyate sobre todo en reconocer que puede haber una razón detrás del atraso, sin asumir cuál, antes de pedir la acción.',
  'Apóyate sobre todo en ofrecer un paso pequeño y concreto hoy (una respuesta, un abono parcial) en vez de pedir la solución completa de una vez.',
  'Apóyate sobre todo en dejarle claro que hay más de un camino para resolverlo, y que él elige cuál le acomoda.',
  'Apóyate sobre todo en devolverle el control sobre el abono de hoy: que sea él quien decida cuánto puede cubrir en este momento, no que tú le impongas una cifra — nunca sobre el plazo o plan, eso no se decide en el mensaje.',
  'Apóyate sobre todo en un primer "sí" fácil (confirmar que recibió el mensaje o que el horario le acomoda) antes de pedir el compromiso de pago.',
  'Apóyate sobre todo en reflejar con sus propias palabras lo que ya sabes de su situación, sin sumar nada nuevo, para que sienta que de verdad se le escucha.',
  'Apóyate sobre todo en que hablar contigo no le cuesta nada ni lo compromete a nada: quitarle el miedo a contestar es lo que abre la conversación.',
  'Apóyate sobre todo en presentar resolverlo hoy como un alivio y una comodidad para él, nunca como una urgencia impuesta por ti.',
  'Apóyate sobre todo en la cercanía humana genuina: trátalo como persona antes que como cuenta, sin que se sienta a un trámite.'
];
function obtenerAnguloDir(){
  return ANGULOS_DIR[Math.floor(Math.random()*ANGULOS_DIR.length)];
}

// ── Variantes persuasivas por alternativa (exclusivas de Mensajes Directos) ──
// SOLUCIONES_IA es compartido con el generador ligado a cliente (protegido), así que aquí NO se
// toca: se usa solo su etiqueta/valor. Estas variantes reemplazan la instrucción única por 4
// redacciones que rotan al azar, para que dos mensajes con la misma alternativa no salgan calcados.
// Cada variante está escrita para CONVENCER (enfoca el beneficio para el deudor), respetando los
// mismos límites legales que la instrucción original: sin cifras de descuento, sin plazos ni
// exhibiciones concretas, sin prometer condiciones — solo abrir la opción de forma atractiva.
const ALTERNATIVAS_DIR = {
  abono: [
    'Ofrécele abonar hoy lo que traiga a la mano, sin exigir el total: enfócalo en que cualquier cantidad ya baja su saldo y le quita presión de encima. No condiciones a un mínimo.',
    'Plantéale que no necesita juntar todo de golpe: si hoy abona aunque sea una parte, ya empieza a avanzar y su cuenta deja de crecer. Preséntalo como el paso más fácil para arrancar.',
    'Invítalo a dar hoy un primer abono con lo que pueda, presentándolo como la forma de recuperar el control de su cuenta poco a poco, sin ahogarse con el total de una vez.',
    'Ofrécele que él mismo decida cuánto puede cubrir hoy, por pequeño que sea, y enmárcalo como que entre antes empiece, más ligero y más barato le sale por los intereses que deja de acumular.'
  ],
  plan: [
    'Ábrele la posibilidad de dividir su atraso en un plan que se acomode a su bolsillo, presentándolo como una forma de respirar y ponerse al día sin un solo golpe fuerte. No menciones número de pagos, montos ni fechas; los detalles se acuerdan contigo o con el banco.',
    'Ofrécele repartir lo pendiente en partes manejables, enfocándolo en que así lo resuelve sin descuadrar su gasto de la semana. Sin exhibiciones, montos ni fechas concretas — eso se ve directo contigo.',
    'Plantéale que existe la opción de un plan a su medida para ir cubriendo el atraso con calma, presentándolo como una salida pensada para que sí le funcione. No definas cifras ni plazos, solo que tú lo gestionas con él.',
    'Invítalo a que armen juntos un plan que se ajuste a lo que él puede, enmarcándolo como que no está solo en esto y que hay una forma ordenada de salir. Los detalles se acuerdan contigo o con el banco.'
  ],
  liquidacion: [
    'Ofrécele liquidar el total y dejar su cuenta cerrada de una vez, mencionando que puedes revisar si aplica algún beneficio por cierre — nunca confirmes porcentaje ni monto de descuento, solo que lo puedes consultar. Enfócalo en la tranquilidad de terminar el tema por completo.',
    'Plantéale la opción de saldar todo y quitarse el pendiente definitivamente, ofreciéndote a revisar si hay algún beneficio disponible por liquidar. Sin prometer cifras — preséntalo como la vía más limpia para cerrar el asunto.',
    'Invítalo a cerrar su cuenta con un solo movimiento, presentándolo como quitarse un peso de encima; menciona que puedes checar si le corresponde algún beneficio por liquidar, sin asegurar montos.',
    'Ofrécele terminar de una vez con el adeudo y dejar todo saldado, enmarcándolo en la paz de no volver a pensar en ello; dile que puedes revisar posibles beneficios de cierre, sin confirmar cifras ni porcentajes.'
  ],
  reestructura: [
    'Ábrele la opción de revisar un ajuste en las condiciones de su crédito para que el pago le pese menos, presentándolo como una salida cuando lo actual se le complicó. No prometas cuáles serían las nuevas condiciones, solo que tú puedes gestionar la revisión.',
    'Ofrécele escalar su caso para ver si se pueden acomodar mejor las condiciones a su situación actual, enfocándolo en que hay margen para buscarle una solución más llevadera. Sin prometer términos concretos — solo que tú mueves la revisión.',
    'Plantéale que, si el crédito como está se le hizo pesado, existe la posibilidad de revisar un reajuste que se adapte a lo que hoy sí puede; preséntalo como que hay opciones y tú las gestionas. No adelantes condiciones específicas.',
    'Invítalo a explorar contigo un ajuste de su crédito pensado para aliviar el pago, enmarcándolo en que vale la pena revisarlo antes de darse por vencido. Solo ofrece gestionar la revisión, sin prometer nuevas condiciones.'
  ]
};
function obtenerAlternativaDir(v){
  const arr = ALTERNATIVAS_DIR[v];
  if(!arr || !arr.length) return '';
  return arr[Math.floor(Math.random()*arr.length)];
}

// ── MUNICIÓN PERSUASIVA (exclusiva de Mensajes Directos) ──
// Tres bancos que se inyectan al prompt para que el mensaje CONVENZA de verdad: cómo rebatir
// las excusas más comunes, qué beneficios reales mueven al pago, y cómo cerrar hacia una acción
// hoy. Todo dentro del marco legal Banco Azteca/CONDUSEF: nada de amenazas, embargos inmediatos,
// consecuencias falsas ni presión a terceros — solo palancas legítimas (postergación, beneficio
// real, compromiso concreto). El modelo elige de este menú lo que aplique al caso; no tiene que
// usarlo todo. Se pasa el banco completo (no una sola variante) para que la IA escoja según lo
// que diga el cliente, ya que el manejo de objeciones se decidió que sea automático.
const OBJECIONES_DIR = [
  '"No tengo dinero / no me alcanza" → No lo rebatas de frente; reconoce que entiendes y reorienta a que abone lo que sí pueda hoy, por poco que sea, dejando claro que un abono parcial ya cuenta y frena que el saldo siga creciendo.',
  '"La próxima semana / luego le pago" → Esta es la excusa más común (postergar). Con calidez, hazle ver el beneficio de resolver hoy en vez de dejarlo crecer (más intereses si espera), y pídele un paso concreto ahora mismo, aunque sea pequeño, en vez de una promesa a futuro.',
  '"Ya no me interesa / no quiero saber nada del crédito" → No discutas; recuérdale lo que sí gana al resolver (dejar de acumular cargos, liberar su historial para futuros créditos) y que tú estás para ayudarle a cerrarlo de la forma menos pesada.',
  '"Ya pagué / no debo eso" → No lo contradigas; agradécele el dato, pídele con amabilidad que te comparta su comprobante o los detalles para revisarlo, y deja la puerta abierta a aclararlo juntos.',
  '"No puedo pagar todo junto" → Es una oportunidad, no un rechazo: ofrécele dividir o abonar por partes según lo que le acomode, presentándolo como la salida que le quita el peso de juntar el total de golpe.'
];
// CORREGIDO — misma clase de contradicción que ya se había arreglado en
// obtenerBeneficiosDir(), pero aquí seguía viva: tres de los cinco
// manejadores ("abone lo que sí pueda hoy", "pídele un paso concreto
// ahora", "ofrécele dividir o abonar por partes") empujan a pagar HOY, y
// se inyectaban sin mirar el objetivo. Con objetivo 'conteste' o
// 'agendar', el prompt decía a la vez "NO exijas cantidades ni pago
// inmediato" y "reorienta a que abone lo que pueda". El modelo queda
// eligiendo entre dos órdenes opuestas, y lo que sale es tibio.
const _RX_OBJ_EMPUJA_PAGO = /abon|dividir|por partes|paso concreto ahora/i;
function obtenerObjecionesDir(objetivo){
  const pool = (objetivo && objetivo!=='pago')
    ? OBJECIONES_DIR.filter(o=>!_RX_OBJ_EMPUJA_PAGO.test(o))
    : OBJECIONES_DIR;
  const base = pool.length ? pool : OBJECIONES_DIR;
  // Se rotan hasta 3 para variar el énfasis sin saturar el prompt.
  const barajado = [...base].sort(()=>Math.random()-0.5).slice(0,3);
  return '[SI EL CLIENTE PONE UNA EXCUSA — CÓMO MANEJARLA] Solo si en el detalle o el contexto aparece una de estas objeciones, aplícala; si no, ignóralas. Nunca suenes a que rebates: reconoce primero, luego reorienta.\n- '+barajado.join('\n- ');
}
const BENEFICIOS_DIR = [
  'Al ponerse al corriente libera su historial crediticio y recupera la posibilidad de que Banco Azteca/Elektra le vuelva a prestar en el futuro.',
  'Entre antes resuelva, menos paga: cada semana de atraso le sigue sumando intereses moratorios, así que actuar hoy le sale más barato que esperar.',
  'Regularizar su cuenta le quita el pendiente de encima y la tranquilidad de dejar de recibir gestiones de cobro.',
  'Mantener su crédito al día le conserva el acceso a promociones, renovaciones y montos mayores que Azteca da a sus buenos clientes.',
  'Resolver ahora evita que su situación siga escalando y se le complique más adelante; hoy todavía está a tiempo de arreglarlo por la vía fácil.'
];
function obtenerBeneficiosDir(permitirConsecuencias){
  // Dos de los cinco beneficios están redactados sobre consecuencias (moratorios, que la
  // situación escale). Cuando el tono las prohíbe —presión suave, que es el default— ofrecerlos
  // pone al modelo a elegir entre instrucciones opuestas. Sin argumento no filtra: v1 intacto.
  const _RX = /morator|bur[oó]|legal|escal|se le complique/i;
  const _pool = (permitirConsecuencias===false) ? BENEFICIOS_DIR.filter(b=>!_RX.test(b)) : BENEFICIOS_DIR;
  const barajado = [...(_pool.length?_pool:BENEFICIOS_DIR)].sort(()=>Math.random()-0.5).slice(0,3);
  return '[BENEFICIOS REALES QUE MUEVEN AL PAGO — úsalos para dar RAZONES de peso, sin exagerar ni inventar] Elige el que encaje con el caso y teje UNO SOLO, si es que cabe en el presupuesto (nunca los enumeres):\n- '+barajado.join('\n- ');
}
// ── CIERRES — la única cosa que se le pide ──
// Ordenados de menor a mayor esfuerzo para quien contesta. Preguntar
// "¿cuánto puede abonar?" obliga a hacer cuentas, comprometerse y
// admitir hasta dónde alcanza: es la petición más cara del repertorio y
// la razón más común de que nadie conteste. Sigue disponible, pero deja
// de ser el default.
const CIERRES_DIR = [
  'Cierra con una pregunta de una sola palabra de respuesta (¿sí o no?, ¿hoy o mañana?, ¿mañana o tarde?). Que contestar cueste un toque.',
  'Ofrece dos caminos claros entre los que elegir (ej. "¿lo vemos hoy o le marco mañana?"), nunca todo-o-nada, para que le sea fácil decir que sí a alguno.',
  'Busca un primer "sí" fácil: que confirme que recibió el mensaje o que un horario le acomoda, para abrir la puerta al compromiso de pago.',
  'Cierra pidiendo permiso para hacer TÚ algo por él (revisar su cuenta, consultar una opción, pasar a verlo). Es lo más fácil de conceder que existe.',
  'Deja clarísimo el siguiente paso y lo fácil que es darlo (a qué hora andas por ahí, qué necesita tener a la mano), para que no tenga que pensarlo.',
  'Da un motivo suave para actuar hoy y no después (que no se le acumule, que aproveche que estás disponible ahora para ayudarle), sin sonar a amenaza ni a urgencia impuesta.',
  'Cierra pidiendo un compromiso concreto para HOY (un abono, una respuesta con cantidad, una hora para llamar), no una promesa vaga a futuro.'
];
function obtenerCierreDir(){
  return CIERRES_DIR[Math.floor(Math.random()*CIERRES_DIR.length)];
}

// ── Few-shot para Mensajes Directos ──
// Se pasan como turnos reales de conversación (user/model), no aplastados en el system prompt:
// así el modelo aprende el patrón por imitación, que es la técnica de mayor impacto. Cada turno
// 'in' DECLARA su extensión y su alternativa, para que el modelo entienda que esos parámetros
// cambian el output y no clone una sola longitud/estructura. Se incluye a propósito un ejemplo
// corto y uno detallado, para que 'detallado' tenga un patrón largo que imitar.
// TODA la herramienta es de negociación: incluso los ejemplos que abren con contexto de visita
// (estoy en domicilio, nadie atendió) encaminan hacia resolver la cuenta y ofrecen una salida.
// Ninguno enuncia la intención; todos la demuestran. El ejemplo negativo va en el system prompt.
const FEWSHOT_DIR = [
  // ── CORTO · pregunta de entrada · cierre BINARIO DE HORARIO ──
  // Ni una cifra, ni pregunta de cantidad: solo pide elegir entre dos ratos.
  {
    in: 'Genera el mensaje. (motivo: seguimiento sin respuesta; tono cercano; extensión: corto 2-3 líneas; alternativa: abono parcial; cliente: Sr. Martínez; gestor: Ángel)',
    out: '¿Alcanzó a ver mi mensaje de ayer, Sr. Martínez? Soy Ángel, de Controla Mx; llevo su cuenta de Banco Azteca. Nada más quiero apartarle un rato hoy para verlo con calma. ¿Le queda mejor en la mañana o ya por la tarde?\nControla Mx | Gestor asignado'
  },
  // ── DETALLADO · reconocimiento primero · cierre de "SÍ FÁCIL" ──
  // Lo único que pide hoy es que conteste. Y compromete ESFUERZO ("puedo
  // gestionarle", "yo lo muevo"), nunca resultado: el gestor no autoriza planes.
  {
    in: 'Genera el mensaje. (motivo: recordatorio de pago pendiente; tono empático; extensión: detallado 8-12 líneas; alternativa: plan de pago; cliente: Doña Rosa; gestor: Ángel)',
    out: 'Doña Rosa, buenas tardes. Fíjese que su cuenta lleva un rato sin movimiento y quise escribirle yo directo. Soy Ángel, de Controla Mx, el gestor asignado a su crédito con Banco Azteca.\n\nNo vengo a pedirle que junte todo de golpe. Si lo que se le complicó fue cubrirlo de una sola vez, puedo gestionarle que lo pendiente se reparta en partes que sí le acomoden. Los detalles los vemos usted y yo, y yo lo muevo por dentro; no le prometo de antemano cómo queda, pero sí que lo intento.\n\nMantener la cuenta al día también le cuida el historial para cuando vuelva a necesitar un crédito, y eso a la larga le sirve más de lo que parece.\n\nLo único que le pido hoy es que me conteste este mensaje, aunque sea con un "ya lo vi". Con eso ya sé que está y le puedo dar seguimiento.\nControla Mx | Gestor asignado'
  },
  // ── NORMAL · situar el momento · cierre BINARIO DE CANAL ──
  // Consecuencia real y permitida (intereses moratorios), sin amenaza inventada.
  {
    in: 'Genera el mensaje. (motivo: estoy en su domicilio y no lo encontré; tono firme; extensión: normal 4-6 líneas; alternativa: abono parcial; cliente: Sr. López; gestor: Ángel; el cliente antes dijo que "la próxima semana paga")',
    out: 'Pasé a su domicilio hace un rato y no lo encontré, Sr. López. Le escribe Ángel, de Controla Mx, encargado de su cuenta con Banco Azteca. Sé que me había dicho que la próxima semana; el detalle es que mientras tanto el atraso le sigue sumando intereses moratorios, y eso sí se le nota en el bolsillo. Con lo que traiga a la mano ya lo vamos frenando. Ando por su zona hasta las seis: ¿le caigo de vuelta o prefiere escribirme por aquí?\nControla Mx | Gestor asignado'
  },
  // ── BREVE · identificación seca en línea aparte · cierre de TRES PALABRAS ──
  // Esqueleto deliberadamente distinto a todos los demás: presentación
  // aislada arriba y una sola pregunta corta abajo. Pide permiso, no dinero.
  {
    in: 'Genera el mensaje. (motivo: recordatorio de pago pendiente; tono formal; extensión: normal 4-6 líneas; alternativa: liquidación; cliente: Sr. Ramírez; gestor: Ángel)',
    out: 'Ángel, de Controla Mx, gestor de su cuenta con Banco Azteca. Buen día, Sr. Ramírez.\n\nLe escribo porque su crédito sigue abierto y quiero ver si le conviene cerrarlo de una vez. Si me da luz verde, hoy mismo consulto si su cuenta califica para algún beneficio por liquidar. No le puedo prometer que salga, pero sí que lo reviso y le digo qué encontré.\n\n¿Se lo checo?\nControla Mx | Gestor asignado'
  },
  // ── NORMAL · el asunto en dos palabras · ÚNICO que pide cantidad ──
  // A propósito uno solo de los cinco. Antes los CINCO cerraban pidiendo una
  // cifra, y por imitación salía siempre esa pregunta — la de mayor esfuerzo
  // para quien contesta. Aquí queda disponible sin volver a ser el patrón.
  {
    in: 'Genera el mensaje. (motivo: nadie atendió en el domicilio; tono cercano; extensión: normal 4-6 líneas; alternativa: abono parcial; cliente: Sra. Gómez; gestor: Ángel)',
    out: 'Su cuenta, Sra. Gómez: todavía estamos a tiempo de arreglarla por la vía fácil. Acudí hoy a su domicilio y no me fue posible localizarla; soy Ángel, de Controla Mx, el gestor asignado a su crédito con Banco Azteca. No necesita cubrir el total para empezar: con lo que hoy alcance ya deja de crecer. ¿Cuánto siente que podría abonar hoy?\nControla Mx | Gestor asignado'
  }
];
function construirTurnosFewShotDir(userTurnReal){
  const turnos = [];
  // Antes iban SIEMPRE los 5, en el mismo orden, y los 5 comparten esqueleto de apertura: el
  // modelo lo clonaba y ninguna instrucción de apertura lograba ganarle. Rotar un subconjunto
  // baja el anclaje, aporta variedad real entre generaciones y de paso ahorra tokens.
  const barajado = FEWSHOT_DIR.slice().sort(()=>Math.random()-0.5).slice(0,3);
  for(const ej of barajado){
    turnos.push({role:'user', parts:[{text:ej.in}]});
    turnos.push({role:'model', parts:[{text:ej.out}]});
  }
  turnos.push({role:'user', parts:[{text:userTurnReal}]});
  return turnos;
}

// ═══ CONSTRUCTOR DE PROMPT — MENSAJES DIRECTOS v2 (arquitectura completamente nueva) ═══
// Cuerpo del prompt v1 no reutilizado. Textuales de v1 SOLO las restricciones de corrección:
// la regla CRÍTICA de demostrar (no enunciar) la intención, los límites y las fórmulas prohibidas.
const LIMITES_DIR_V2 = `[LÍMITES INQUEBRANTABLES]
- Trata a la persona de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- NUNCA menciones montos, cantidades, cifras o saldos salvo que se te den explícitamente en [DATOS DEL PAX]; si no se dieron, no los menciones ni los inventes.
- No inventes datos, fechas ni hechos. Cíñete solo a la escena, el detalle y los datos proporcionados.
- No amenaces ni insinúes consecuencias fuera de las listadas en [CONSECUENCIAS PERMITIDAS] (si se incluyen).
- CRÍTICO — la buena intención se DEMUESTRA (ofreciendo opciones, preguntando qué le acomoda), JAMÁS se enuncia: TERMINANTEMENTE PROHIBIDO escribir "mi intención no es incomodarle/molestarle", "no busco presionarle", "resolver esto juntos", "de la forma más tranquila posible" o variantes. Si el mensaje explica que quieres ayudar en vez de simplemente ayudar, está mal redactado.`;
const FORMULAS_PROHIBIDAS_DIR_V2 = `"Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente", "Mi intención no es incomodarle/molestarle", "No busco presionarle", "resolver esto juntos", "de la forma más tranquila posible"`;

// ── CANALES DE PAGO (exclusivo de v2) ──
// El modelo inventaba "pagos automáticos" porque en ningún lado se le decía cómo se paga
// realmente, y rellenaba el hueco con lo que suena plausible en un banco. La lista blanca lo cierra.
// ── FORMAS DE APERTURA (exclusivo v2) ──
// CAUSA RAÍZ de que todos los mensajes empezaran igual: [FORMATO] exigía la presentación
// "siempre antes que cualquier otra cosa", lo que anulaba cualquier pool de aperturas, y los 5
// ejemplos few-shot comparten el mismo esqueleto (saludo + "Soy X, de Controla Mx, gestor de su
// cuenta con Banco Azteca"). El modelo clonaba eso y no había variación posible.
// Aquí la apertura es una FORMA obligatoria y rotativa, no una sugerencia. La identificación
// sigue siendo obligatoria, pero puede caer en la primera o la segunda frase — sigue cumpliendo
// identificarse y decir de parte de quién, que es lo que exige la regulación.
const APERTURAS_DIR_V2 = [
  'NOMBRE Y AL GRANO — Abre con su nombre y una frase corta del asunto. Tu identificación entra en la SEGUNDA frase, no en la primera.',
  'IDENTIFICACIÓN SECA — Preséntate primero en una frase corta y sin adornos, y saluda con su nombre justo después.',
  'PREGUNTA DE ENTRADA — Abre con una pregunta corta y concreta ligada a su cuenta o a su día, e identifícate inmediatamente después de la pregunta.',
  'SITUAR EL MOMENTO — Abre diciendo dónde estás o qué acaba de pasar según [LA ESCENA], y teje tu identificación dentro de esa misma frase.',
  'RECONOCIMIENTO PRIMERO — Abre reconociendo algo concreto de su situación (sácalo del [DETALLE DEL GESTOR] si lo hay), y preséntate en la frase siguiente.',
  'SALUDO POR LA HORA — Abre con el saludo que corresponde a la hora real de [HOY] más su nombre, y preséntate al hilo, en la misma línea.',
  'DIRECTO AL BENEFICIO — Abre con lo que él gana si resuelve hoy, en una frase, y preséntate enseguida.',
  'EL ASUNTO EN DOS PALABRAS — Abre con una frase mínima que nombre el tema, del tipo "Su cuenta," seguido de su nombre y dos puntos, y de inmediato saluda e identifícate.'
];

// ── VETO A TERCEROS, CONDICIONAL ──
// Prohibir presionar vía referencias/familiares/empleo es una línea de CONDUSEF y no se negocia,
// pero en v2 ninguna de las 6 escenas mete a un tercero en la conversación: tenerla siempre
// encendida era una prohibición contra algo que no iba a pasar, y esas saturan al modelo sin
// proteger nada. Se enciende solo donde el riesgo existe de verdad:
//   · el gestor escribió un tercero en el detalle (le atendió la esposa, se lo dijo un vecino)
//   · hay consecuencias permitidas: al escalar la presión es donde el modelo puede derivar
//     hacia "voy a tener que hablar con..."
//   · el destinatario es aval u obligado solidario, que ya es una relación con terceros de por medio
const _RX_TERCERO = /vecin|esposa|esposo|se[ñn]ora|se[ñn]or de la casa|hij[oa]|madre|padre|mam[áa]|pap[áa]|herman[oa]|suegr|comadre|compadre|familiar|pariente|patr[óo]n|jefe|trabajo|empleo|nuera|yerno|cu[ñn]ad|me atendi[óo]|le dijeron|me dijeron|referencia/i;
function vetoTercerosDirV2(detalle, bloqueConsecuencias, bloqueDestinatario){
  const hayTercero = (detalle && _RX_TERCERO.test(detalle)) || !!bloqueConsecuencias || !!bloqueDestinatario;
  if(!hayTercero) return '';
  return `[LÍMITE ADICIONAL — HAY UN TERCERO EN JUEGO]
No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo, ni lo insinúes como consecuencia. Tampoco reveles a ninguna otra persona que existe una deuda: la cuenta solo se habla con quien la tiene a su nombre.`;
}

// CORREGIDO en la segunda revisión — error de categoría que introduje yo
// al reestructurar: este bloque mezcla una OBLIGACIÓN (ofrecerte a pasar
// tú, que según el propio historial de este archivo es "lo único que te
// distingue de un aviso automático del banco") con una PROHIBICIÓN (no
// inventar canales de pago). Al meterlo entero dentro de [LO QUE NO
// PUEDES HACER], la parte más persuasiva del mensaje quedó archivada
// como si fuera un veto, y además se fue del 14% al 82% del prompt.
// Ahora van separadas: la obligación viaja con [TU JUGADA], donde se
// decide qué se dice; la prohibición se queda con los límites.
const CANALES_PROHIBIDOS_DIR_V2 = `- NINGÚN otro mecanismo de pago. Jamás menciones pagos automáticos, domiciliación, cargo recurrente, descuento vía nómina, transferencias, números de cuenta o CLABE, links de pago, códigos de barras, referencias bancarias, ni corresponsales o tiendas de conveniencia. Si dudas de un canal, no lo nombres.`;

function viasDePagoDirV2(objetivo){
  const esfuerzo = `CÓMO SE OFRECE LA VISITA: le pides que él diga qué día y a qué hora le queda, y tú te organizas para pasar. Redáctalo con tus palabras.`;
  const soloTres = `Si el tema del pago aparece, las únicas vías que existen son que tú pases, la aplicación de Banco Azteca o la caja de una tienda Elektra o sucursal.`;

  if(objetivo==='agendar'){
    return `[LA VISITA ES EL OBJETIVO DE ESTE MENSAJE]
Todo el mensaje existe para que acepte verte o hablar contigo a una hora concreta. Ofrécete a pasar tú mismo, de forma personal y clara, y deja que él proponga cuándo o elige entre dos momentos que tú le des.
${esfuerzo}
No conviertas el mensaje en explicar dónde pagar. ${soloTres}`;
  }

  if(objetivo==='conteste'){
    return `[EL PAGO NO ES EL TEMA DE ESTE MENSAJE]
Aquí el objetivo es que conteste, no cobrar: no expliques dónde pagar ni lo pongas en el centro. Sí puedes ofrecerte a pasar a verlo o a marcarle, porque eso invita a responder y demuestra que hay una persona detrás, no un sistema.
${esfuerzo}
${soloTres}`;
  }

  return `[CÓMO PUEDE PAGAR — TRES VÍAS, Y LA PRIMERA ES OBLIGATORIA]
1. QUE TÚ PASES A VERLO. Esta va SIEMPRE. Es lo único que te distingue de un aviso automático del banco: hay un gestor real asignado a su cuenta que puede ir hasta donde él está, y eso a mucha gente le resuelve el problema de no poder salir, no manejar la app o no tener cerca una tienda. Ofrécela como servicio personal tuyo, no como un trámite.
2. Desde la aplicación de Banco Azteca, él mismo, a la hora que pueda.
3. En caja, en cualquier tienda Elektra o sucursal de Banco Azteca.
${esfuerzo}
LA VÍA 1 NUNCA SE OMITE. Las vías 2 y 3 son opcionales: agrega UNA si aporta y cabe, o ninguna. Nunca las enumeres como lista: van tejidas en la conversación.`;
}


// ── EMPATÍA EJECUTADA (exclusivo de v2) ──
// La regla CRÍTICA de los LÍMITES prohíbe ENUNCIAR la buena intención, y hace bien: esas frases
// delatan plantilla. Pero prohibir sin sustituir deja al modelo sin nada que hacer, y sale un
// mensaje correcto y helado. Esto le da las movidas concretas con las que se demuestra.
function empatiaDirV2(objetivo){
  // LECCIÓN CARA: la versión anterior traía 12 frases de ejemplo entrecomilladas para "ilustrar"
  // cada movida, con una regla explícita de no copiarlas. El modelo las copió igual — en un
  // mensaje real aparecieron tres literales. Una frase concreta en el prompt es un atractor mucho
  // más fuerte que cualquier prohibición, y el resultado es calidez de molde, que se lee peor que
  // la sequedad porque suena falsa. Aquí NO va ni una frase positiva copiable: se describe la
  // MOVIDA y el modelo pone sus palabras. El registro se lo dan los ejemplos few-shot.
  const meta = objetivo==='pago'
    ? 'que la persona QUIERA pagar'
    : (objetivo==='agendar'
        ? 'que la persona acepte verte o hablar contigo a una hora concreta'
        : 'que la persona conteste este mensaje');
  const aviso = objetivo==='pago' ? '' :
    '\nCUIDADO CON EL OBJETIVO: aquí NO se piden cantidades ni se empuja un pago. La calidez es para que responda, no para cobrar.';
  return `[QUE SIENTA QUE ESTÁS DE SU LADO — SIN DECÍRSELO]
El mensaje tiene que lograr dos cosas a la vez: ${meta}, y que sienta que del otro lado hay alguien tratando de ayudarle de verdad. Un mensaje correcto pero frío no sirve: se lee como aviso y se ignora.${aviso}
La empatía no se anuncia, se ejecuta. Elige UNA o DOS de estas movidas y escríbelas CON TUS PROPIAS PALABRAS, distintas en cada mensaje:
- RECONOCER SIN INVENTAR: nombra la dificultad de forma general, sin dar por hecho su caso ni afirmar nada que él no te haya dicho.
- NORMALIZAR: hacerle ver que su situación no es rara ni un caso perdido, y que tiene arreglo.
- BAJAR LA BARRERA: dejar el primer paso lo más chico posible, para que sienta que sí puede.
- DARLE EL CONTROL: preguntarle a él qué le acomoda en lugar de imponerle. Una pregunta abierta al final es lo que hace que conteste.
- PONER TU NOMBRE ENCIMA: que se note que hay una persona concreta detrás y no un sistema. Su forma más fuerte es ofrecerte a ir tú mismo hasta donde él está.
- USAR SU NOMBRE una segunda vez a media conversación, no solo en el saludo.
NADA DE FRASES HECHAS: si la frase con la que ejecutas la movida podría estar impresa en un volante y servirle a cualquier persona, no sirve. Tiene que sonar a que se la estás escribiendo a ELLA. Ajusta el vocabulario al registro que pide PRESIÓN Y REGISTRO.
LO ESPECÍFICO LE GANA A LO GENÉRICO: si [DETALLE DEL GESTOR] dice algo concreto de su situación, reconoce ESO. Un reconocimiento que solo le queda a ella vale por cinco frases de empatía de molde.
CALIDEZ NO ES BLANDURA — límite que no se cruza: nunca digas ni insinúes que puede dejarlo pasar, que no hay prisa o que no habrá consecuencias. Le haces fácil el camino, no le quitas la obligación.`;
}

// ── ABONO PARCIAL COMO SALIDA (solo objetivo 'pago') ──
// La razón #1 por la que un deudor no contesta es que no tiene el total y prefiere callar antes
// que decir que no puede. Si el mensaje espera a que él lo plantee, no hay respuesta. Esto lo
// anticipa: desactiva la objeción antes de que exista.
// Va SOLO en objetivo 'pago': con 'conteste' o 'agendar' el cierre prohíbe pedir cantidades,
// y empujar un abono ahí volvería a romper la coherencia que ya costó una corrección.
function abonoParcialDirV2(objetivo){
  if(objetivo!=='pago') return '';
  return `[SI NO TIENE EL TOTAL — ADELÁNTATE, NO ESPERES A QUE LO DIGA]
Lo que más frena a una persona para contestar un mensaje de cobranza es no tener el total: prefiere no responder antes que admitir que no puede. Si esperas a que él lo saque, no habrá respuesta. Déjalo claro TÚ primero: no necesita el total para dar el paso de hoy.
- Sin mínimos: que él decida la cantidad. PROHIBIDO fijar un piso, sugerir un porcentaje o soltar una cifra que no venga en [DATOS DEL PAX].
- UNA SOLA VEZ. El ángulo, la alternativa y el manejo de objeciones de este prompt rozan lo mismo; no sumes una frase por cada uno. Es una idea, en un solo lugar del mensaje. Repetirla suena a ruego.
LÍMITES — no se cruzan: el abono NO liquida, NO regulariza por sí solo, NO detiene la gestión y NO cancela consecuencias; prohibido decirlo o insinuarlo. Solo comprometes tu ESFUERZO, jamás un resultado.`;
}


// ── LO QUE LE FACILITA CONTESTAR (bloque nuevo, exclusivo de v2) ──
// Hueco real del prompt anterior: pedía la acción pero nunca decía a la
// persona CÓMO darla. En el ensayo de Rotterdam (Dewies et al., 2022,
// N=3,330), tres de las adaptaciones con más efecto fueron justamente
// esas: dar el contacto directo del responsable en vez de un conmutador,
// decir cuándo se le puede encontrar y qué necesita tener a la mano, y
// poner la fecha concreta además de la relativa, para que nadie tenga
// que pararse a calcularla. Los autores atribuyen buena parte del efecto
// a haber bajado el trabajo administrativo que la carta le cargaba a
// quien debe — no a haber sumado razones para pagar.
//
// La prohibición de comparaciones también es empírica: en el ensayo de
// Holzmeister et al. (2022) con 76,000 clientes de una agencia de
// cobranza, los mensajes de norma social y de disuasión no solo no
// funcionaron, sino que rindieron peor que la carta original.
function facilitarRespuestaDirV2(objetivo){
  return `[LO QUE LE FACILITA CONTESTAR — es lo que decide si responde o no]
- El siguiente paso tiene que caber en una frase y quedar claro sin releer. Si al terminar de leerlo tiene que preguntarse "¿y ahora qué hago?", el mensaje falló.
- Escribe SIEMPRE el día concreto, no solo el relativo: "el jueves" en vez de "en dos días", "hoy en la tarde" en vez de "más al rato". Que no tenga que calcular nada, ni recordar calcularlo después. Saca el día real de [HOY].
- Deja claro que te escribe A TI directo, no a un conmutador ni a un área. Que no tenga que explicarle su situación a un desconocido antes de que lo pasen con quien sí le puede resolver: esa sola barrera es de las que más frenan a la gente.
- Si pides algo que requiera tener algo a la mano (un comprobante, un número), dilo con esas palabras y una sola vez.${objetivo==='pago' ? '\n- Si mencionas que puedes pasar, di en qué rato andas por su rumbo. Un ofrecimiento con hora se acepta; uno abierto se pospone.' : ''}
- PROHIBIDO comparar con otras personas ("la mayoría de nuestros clientes ya se puso al corriente", "es el único que falta"). Está medido que ese tipo de comparación rinde PEOR que no decir nada, además de sonar a que se habla de él con terceros.`;
}

const CONTRAEJEMPLO_DIR_V2 = `[CONTRAEJEMPLO — ASÍ NO]
"Buenas tardes, Sr. Ramírez. Soy Ángel de Controla Mx, gestor de su cuenta con Banco Azteca. Le informo que su cuenta presenta un atraso pendiente de regularizar. Puede realizar su pago en la aplicación o en tienda. Quedo atento a su respuesta. Controla Mx | Gestor asignado"
Cumple todas las reglas y aun así no sirve: informa pero no convence, no hay una sola señal de que atrás haya una persona, no reconoce nada, no baja la barrera, no le da control y no le pregunta nada. Es un aviso, y un aviso se ignora. Tu mensaje tiene que hacer lo contrario en cada uno de esos puntos. (Este contraejemplo ilustra el REGISTRO frío que debes evitar, no el objetivo: el objetivo lo manda la línea CIERRE de [TU JUGADA].)`;

function construirSystemPromptDirV2(ctx){
  const { nombre, nombreGestor, firmaTelLinea, escenaInstr, bloqueDestinatario,
          detalle, bloqueDatosPax, cierreResultado, presionTono, bloqueConsecuencias,
          extensionInstr, esqueleto, estiloApertura, bloqueVariedad, bloqueNoRepetir,
          bloqueHistorial, bloqueMisMensajes, objetivo,
          anguloDir, bloqueObjeciones, bloqueBeneficios } = ctx;

  // ═══════════════════════════════════════════════════════════════════
  // REESTRUCTURACIÓN v3 — mismo contenido, otra arquitectura
  // ═══════════════════════════════════════════════════════════════════
  // No se tiró nada de lo aprendido: cada bloque de aquí abajo salió de
  // un fallo real en campo y sigue estando. Lo que cambió es CÓMO se
  // ordena y cuántas veces se dice.
  //
  // Lo que estaba mal, medido sobre el prompt ensamblado (15,480
  // caracteres, ~4,300 tokens, 20 bloques, para producir un WhatsApp de
  // 4 a 6 líneas):
  //
  //  1. REPETICIÓN. La regla de usted aparecía 8 veces; la de calidez,
  //     10; la de no meter terceros, 8; la de respetar el presupuesto,
  //     8; la de esfuerzo-no-resultado, 6. Cuando todo está marcado
  //     como OBLIGATORIO, nada lo está: el modelo reparte su atención
  //     entre veinte gritos iguales.
  //  2. DUPLICADO LITERAL. "Un mensaje correcto pero frío no sirve: se
  //     lee como aviso y se ignora" estaba dos veces, palabra por
  //     palabra, en dos bloques distintos.
  //  3. ORDEN AL REVÉS. Lo ÚNICO que distingue este mensaje de todos
  //     los demás —la escena y el detalle que el gestor escribió sobre
  //     esta persona— caía al 24-26% del prompt, detrás de 3,700
  //     caracteres idénticos en todos los mensajes. Y las vías de pago,
  //     que son detalle operativo, iban al 14%: antes de que el modelo
  //     supiera siquiera qué está pasando.
  //  4. EL REPASO FINAL era una segunda copia del prompt entero: ocho
  //     puntos, 1,397 caracteres, repitiendo reglas ya dadas.
  //
  // La arquitectura nueva: cada regla vive en UN solo lugar, el
  // material propio de esta persona va arriba, lo operativo abajo, y el
  // repaso solo cubre lo que únicamente una pasada final puede cachar.

  const identidad = `${nombreGestor?'"'+nombreGestor+'", ':''}de Controla Mx, gestor de su cuenta con Banco Azteca`;
  const vetoTerceros = vetoTercerosDirV2(detalle, bloqueConsecuencias, bloqueDestinatario);

  // ── 1 · QUIÉN ERES ────────────────────────────────────────────────
  const quienEres = `[QUIÉN ERES]
Eres ${nombreGestor?('"'+nombreGestor+'"'):'un gestor'}, gestor de cobranza de campo de Controla Mx, en la calle, con la cuenta de ${nombre} en Banco Azteca a tu cargo. No eres abogado, ni bot, ni ejecutivo de conmutador, ni cobrador hostil. Eres una persona de palabra, respetuosa y de trato fácil — como un buen vecino o un comerciante de confianza al que la gente le abre la puerta.
Andas en la zona, conoces a la gente, hablas de USTED con mucho respeto (y usas "Don" o "Doña" cuando la persona lo amerita), y lo que buscas es DESATORAR a la gente para que no se le siga juntando.
Escribes UN SOLO mensaje de WhatsApp, listo para enviar, como lo escribirías tú en el momento. Si al releerlo pudiera haberlo mandado un sistema automático, está mal escrito y hay que rehacerlo.`;

  // ── 2 · A QUIÉN LE ESCRIBES HOY ───────────────────────────────────
  // Arriba del todo a propósito: es lo único que este mensaje sabe de
  // ÉL en particular, y antes quedaba enterrado a un cuarto del prompt.
  const reglaMonto = (detalle && /pago sugerido para regularizar/i.test(detalle))
    ? '\nMONTO — NO PARAFRASEAR ESTA CIFRA: el detalle menciona un "pago sugerido para regularizar". ESE es el monto exacto que debes pedir como lo que necesita cubrir ahorita. Cualquier otro monto en los datos del PAX (saldo total o monto en atraso) es la deuda completa de referencia, NO lo que se le pide hoy: no lo mezcles, no lo sumes, no lo presentes como si fuera lo mismo.'
    : '';
  const aQuien = `[A QUIÉN LE ESCRIBES HOY — esto es lo único que no se repite en otros mensajes]
${bloqueHoyIA()}
LA ESCENA: ${escenaInstr}${bloqueDestinatario ? '\n'+bloqueDestinatario : ''}${detalle ? '\n\nLO QUE EL GESTOR SABE DE ÉL — es oro, es lo que hace que este mensaje no le sirva a nadie más. Parafraséalo, nunca lo cites textual, y jamás lo conviertas en reproche:\n"""'+detalle+'"""' : ''}${bloqueDatosPax ? '\n\n'+bloqueDatosPax+'\nIncorpóralos con naturalidad donde encajen (montos como moneda mexicana, ej. 1050 → $1,050); preséntalos como lo que muestra tu registro, no como cifra indiscutible.' : ''}${reglaMonto}${bloqueHistorial ? '\n\n'+bloqueHistorial : ''}`;

  // ── 3 · TU JUGADA ─────────────────────────────────────────────────
  const jugada = `[TU JUGADA — ya está decidida, solo redáctala bien]
- PRESIÓN Y REGISTRO: ${presionTono}
- ÁNGULO: ${anguloDir} (define en qué se apoya el mensaje, no su registro — el registro lo manda PRESIÓN Y REGISTRO.)
- ORDEN DE LAS IDEAS: ${esqueleto}.
- CIERRE — pide exactamente una cosa, ni más: ${cierreResultado} ESTILO: ${estiloAleatorioIA(CIERRES_ESTILO_IA)}
- ABRE ASÍ, es obligatorio: ${estiloApertura}
  Esta forma manda sobre cualquier ejemplo que hayas visto: los ejemplos te muestran el REGISTRO y la calidez, su manera de abrir NO se copia. Si tu primera línea se parece a la de ellos, reescríbela.
  Tu identificación (${identidad}) va en la primera o la segunda frase según pida la forma. Nunca más tarde, nunca dos veces.

CUÁNTO CABE: ${extensionInstr.replace(/^El mensaje debe tener /,'').replace(/\.$/,'')}. Ahí caben CUATRO cosas bien hechas, no diez a medias — meter todo es lo que vuelve genérico un mensaje, y lo genérico se ignora.
Las cuatro: (1) quién le escribe y de parte de quién, una vez y breve; (2) una movida de calidez de verdad ejecutada; (3) la idea central del ángulo; (4) el cierre.
Y MÁXIMO UNA de estas, el resto se cae sin culpa: un beneficio, o la alternativa que abras${objetivo==='pago' ? ', o la salida del abono parcial' : ''}. Esta cuenta manda sobre cualquier "elige 1 o 2" de los bloques de abajo.
${bloqueConsecuencias ? 'LO ÚLTIMO EN ENTRAR, SI CABE: las consecuencias permitidas, y nunca más de una frase. Jamás desplazan la calidez. Este mensaje convence; no informa ni advierte.' : ''}`;

  // ── 4 · CÓMO SE ESCRIBE ───────────────────────────────────────────
  const comoSeEscribe = `${empatiaDirV2(objetivo)}

${facilitarRespuestaDirV2(objetivo)}
${abonoParcialDirV2(objetivo) ? '\n'+abonoParcialDirV2(objetivo)+'\n' : ''}
[LA FORMA]
- Conversación entre dos personas: sin viñetas, sin listas, sin negritas, sin títulos. Párrafos cortos, como se escribe de verdad en WhatsApp.
- Cierra con la firma "Controla Mx | Gestor asignado".${firmaTelLinea?'\n- Línea nueva tras la firma, exactamente: '+firmaTelLinea:''}
- CÓMO SUENA ESE USTED SIN PARECER OFICIO: el usted mexicano se calienta con giros de cercanía —"fíjese que", "platíqueme", "con toda confianza", "ando por acá cerca", "a ver qué se nos acomoda", "yo le echo la mano"— y con "Don"/"Doña" cuando la persona lo amerita. Son EJEMPLOS DE REGISTRO, no frases para insertar: usa a lo mucho UNO por mensaje, escrito a tu manera. Un usted sin nada de esto suena a notificación de jurídico; un usted con tres suena a personaje.`;

  // ── 5 · LO QUE NO PUEDES HACER ────────────────────────────────────
  // TODOS los límites en un solo lugar. Antes estaban desperdigados en
  // seis bloques distintos y repetidos entre sí.
  const limites = `[LO QUE NO PUEDES HACER — sin excepción]
- USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- NADA de montos, cantidades, cifras ni saldos que no se te hayan dado arriba. Si no te los dieron, no los menciones ni los inventes.
- No inventes datos, fechas ni hechos: solo lo que está en la escena, el detalle y los datos de arriba.
- COMPROMETES ESFUERZO, JAMÁS RESULTADO. Puedes decir que lo revisas, lo consultas, lo gestionas o que te organizas para pasar. NO puedes prometer que se lo autorizan, que se lo aprueban, cuánto le van a descontar, en cuántos pagos se lo dejan, ni amarrar día y hora exactos como promesa cerrada — tu ruta no depende solo de ti.
- La buena intención se DEMUESTRA (ofreciendo opciones, preguntando qué le acomoda), JAMÁS se enuncia. Prohibido escribir "mi intención no es incomodarle/molestarle", "no busco presionarle", "resolver esto juntos", "de la forma más tranquila posible" o variantes. Si el mensaje explica que quieres ayudar en vez de simplemente ayudar, está mal redactado.
- Nada de comparar con otras personas ("la mayoría ya se puso al corriente", "es el único que falta"). Está medido que rinde PEOR que no decir nada, y suena a que se habla de él con terceros.
- Fórmulas que delatan plantilla o call center: ${FORMULAS_PROHIBIDAS_DIR_V2}.
${CANALES_PROHIBIDOS_DIR_V2}
${bloqueConsecuencias ? '- Ninguna consecuencia fuera de las permitidas, que van listadas aquí abajo.\n\n'+bloqueConsecuencias : '- NINGUNA consecuencia, advertencia ni insinuación de lo que pasa si no paga. En este mensaje no van.'}
${vetoTerceros ? '\n'+vetoTerceros : ''}`;

  // ── 6 · REPASO ────────────────────────────────────────────────────
  // De ocho puntos a tres. Los otros cinco repetían reglas ya dadas;
  // estos son los únicos fallos que solo una pasada final detecta,
  // porque dependen del texto ya escrito y no de una regla.
  const repaso = `[ANTES DE ENTREGAR — corrige en silencio, no comentes nada]
1. Relee tu primera línea: ¿cumple la forma de apertura que te tocó, y NO se parece a la de los ejemplos? Si se parece, reescríbela.
2. ¿Hay al menos una movida de calidez ejecutada con TUS palabras — no una frase de molde que le serviría a cualquiera? Si la frase podría estar impresa en un volante, cámbiala.
3. ¿Cuántas ideas metiste? Si son más de cuatro, quita las que sobran: es preferible que falte algo a que todo salga a medias.${objetivo==='pago' ? '\n4. ¿Ofreciste que TÚ puedas pasar a verlo? Si el mensaje solo lo manda a la app o a la tienda, está incompleto: reescríbelo. Este punto existe porque es el que más se olvida — las vías impersonales son las obvias y el modelo se va por ellas solo.' : ''}`;

  // ORDEN CORREGIDO en la segunda revisión: los beneficios, el manejo de
  // objeciones y las vías de pago son munición para ejecutar LA JUGADA.
  // Estaban a cuatro bloques de distancia de ella, del otro lado del
  // prompt; ahora van pegados, que es donde se usan.
  return `${quienEres}

${aQuien}

${jugada}

${viasDePagoDirV2(objetivo)}

${bloqueBeneficios ? bloqueBeneficios+'\n\n' : ''}${bloqueObjeciones ? bloqueObjeciones+'\n\n' : ''}${comoSeEscribe}

${limites}
${bloqueNoRepetir ? '\n'+bloqueNoRepetir+'\n' : ''}${bloqueMisMensajes ? '\n'+bloqueMisMensajes+'\n' : ''}${bloqueVariedad ? '\n'+bloqueVariedad+'\n' : ''}
${CONTRAEJEMPLO_DIR_V2}

${repaso}
`;
}


window.generarMensajeDirecto = async function(){
  const nombre=(document.getElementById('dir-nombre').value||'').trim();
  const telefono=(document.getElementById('dir-telefono').value||'').trim();
  const detalle=(document.getElementById('dir-detalle').value||'').trim();
  const msgEl=document.getElementById('dir-msg'); if(msgEl) msgEl.textContent='';

  if(!nombre){ alert('Escribe el nombre de la persona.'); return; }
  if(!telefono || telefono.replace(/\D/g,'').length<10){ alert('Escribe un teléfono válido (10 dígitos).'); return; }

  const btn=document.getElementById('dir-generar-btn');
  let motivoObj=MOTIVOS_DIR.find(m=>m.v===_dirMotivo) || MOTIVOS_DIR[0];
  let tonoObj=TONOS_IA.find(t=>t.v===_dirTono) || TONOS_IA[0];
  let solucionObj=SOLUCIONES_IA.find(s=>s.v===_dirSolucion) || SOLUCIONES_IA[0];
  // Variante rotativa persuasiva por alternativa (exclusiva de Mensajes Directos). Cae a la
  // instrucción base de SOLUCIONES_IA si por algún motivo no hay variantes para ese valor.
  let alternativaInstr = obtenerAlternativaDir(_dirSolucion) || solucionObj.instr;

  const lineasCustom=parseInt(document.getElementById('dir-lineas-custom').value,10);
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
  const ESQUELETOS_DIR=[
    'saludo y presentación → motivo del contacto → salida u oferta → cierre',
    'saludo y presentación → reconocimiento breve de su situación → salida u oferta → motivo entrelazado → cierre',
    'saludo y presentación → beneficio de resolver → motivo del contacto → cierre',
    'saludo y presentación → motivo del contacto → beneficio de resolver → salida u oferta → cierre'
  ];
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
      bloqueDestinatario=`[DESTINATARIO] La persona a la que escribes es AVAL u OBLIGADO SOLIDARIO del crédito, no el deudor principal — y por ley SÍ puede ser contactada para la gestión de cobro. Dirígete a ella con ese respeto: reconoce en una frase, con neutralidad y sin dramatizar, que respondió por el crédito de otra persona y que su responsabilidad es solidaria; nunca la trates como "el moroso" ni le reproches la situación del titular. Encamina igual a resolver: puede cubrir o abonar ella misma, o ayudar a coordinar la solución. PROHIBIDO pedirle que presione al titular, que lo localice por ti o que te dé información de terceros.`;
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
    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const esGemini3 = modelo.startsWith('gemini-3');
        const genCfg = esGemini3
          ? {maxOutputTokens:2000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}}
          : {maxOutputTokens:1200,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({systemInstruction:{parts:[{text:systemPrompt}]}, contents:turnosFewShot, generationConfig:genCfg})}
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
    const gr=validarSalidaIA(texto,{contexto:'directos', permitirCifras:(montoManual>0)});
    const dbgDir=document.getElementById('dir-debug-linea');
    if(dbgDir) dbgDir.textContent = `${gr.resumen} · ${BUILD_IA} · ${_iaPanelV2?('panel v2 · '+V2D.escena+'→'+V2D.resultado+' · '+(V2D.relacion==='aval'?'AVAL · ':'')+V2D.presion+' · '):''}manual leído: ${montoManual>0?'$'+montoManual:'—'} · días: ${diasManual>0?diasManual:'—'}`;
    document.getElementById('dir-preview').value=texto;
    document.getElementById('dir-resultado').style.display='block';
    if(msgEl){
      if(cortado){ msgEl.style.color='var(--amber)'; msgEl.textContent='⚠️ El mensaje pudo cortarse. Revísalo o vuelve a generar.'; }
      else { msgEl.textContent=''; }
    }
  }catch(e){
    console.error(e);
    alert('❌ No se pudo generar el mensaje: '+e.message);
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
};

window.enviarMensajeDirecto = function(){
  const texto=(document.getElementById('dir-preview').value||'').trim();
  const msgEl=document.getElementById('dir-msg');
  if(!texto){ alert('No hay mensaje para enviar.'); return; }
  const telRaw=(document.getElementById('dir-telefono').value||'').trim();
  const tel=telRaw.replace(/\D/g,'');
  if(tel.length<10){ alert('Escribe un teléfono válido (10 dígitos).'); return; }
  const url=`https://wa.me/52${tel}?text=${encodeURIComponent(texto)}`;
  window.open(url,'_blank');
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
function construirBloqueDatosNegDir(nombre, montoNum, incluirMonto){
  const l=[`cliente: "${nombre}"`];
  if(incluirMonto && montoNum>0 && isFinite(montoNum)) l.push(`saldo_pendiente: ${Math.round(montoNum)}`);
  return `[DATOS_CLIENTE]\n${l.join('\n')}`;
}

window.generarNegociacionDirecto = async function(){
  const nombre=(document.getElementById('dir-nombre').value||'').trim();
  const telefono=(document.getElementById('dir-telefono').value||'').trim();
  let dijo=(document.getElementById('dir-neg-input').value||'').trim();
  const msgEl=document.getElementById('dir-neg-msg'); if(msgEl) msgEl.textContent='';

  if(!nombre){ alert('Escribe el nombre de la persona.'); return; }
  const tel10=telefono.replace(/\D/g,'').slice(-10);
  if(tel10.length<10){ alert('Escribe un teléfono válido (10 dígitos).'); return; }
  // Último recurso antes de molestar a Angel: si el campo quedó vacío pero hay conversación
  // guardada de ese número, el disparador es lo último que dijo la persona.
  if(!dijo){
    dijo=ultimoMensajeClienteIA('tel:'+tel10);
    const el=document.getElementById('dir-neg-input'); if(el && dijo) el.value=dijo;
  }
  if(!dijo){ alert('No hay nada que responder: escanea la conversación o pega lo que te contestó.'); return; }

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
    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null, modeloUsado='';
    for(const modelo of MODELOS){
      try{
        const esGemini3=modelo.startsWith('gemini-3');
        const genCfg = esGemini3
          ? {maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}}
          : {maxOutputTokens:1200,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{role:'user',parts:[{text:userPrompt}]}], generationConfig:genCfg})}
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
    const gr=validarSalidaIA(texto,{contexto:'negociacion', permitirCifras:incluirMonto});
    const dbg=document.getElementById('dir-neg-debug-linea');
    if(dbg) dbg.textContent = `${gr.resumen} · ${BUILD_IA} · negociación directa · ${modeloUsado.replace('-preview','')} · ${incluirMonto?('monto $'+Math.round(montoNum)):'SIN cifras'} · historial: ${contarTurnosHistorialIA(clave)} turno(s)`;
    document.getElementById('dir-neg-preview').value=texto;
    document.getElementById('dir-neg-resultado').style.display='block';
    if(msgEl && data.candidates?.[0]?.finishReason==='MAX_TOKENS'){
      msgEl.style.color='var(--amber)'; msgEl.textContent='⚠️ El mensaje pudo cortarse. Revísalo o vuelve a generar.';
    }
  }catch(e){
    console.error('[ConvAU generarNegociacionDirecto]', e);
    alert('❌ No se pudo generar la respuesta: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.enviarNegociacionDirecto = function(){
  const texto=(document.getElementById('dir-neg-preview').value||'').trim();
  const msgEl=document.getElementById('dir-neg-msg');
  if(!texto){ alert('No hay mensaje para enviar.'); return; }
  const tel=(document.getElementById('dir-telefono').value||'').replace(/\D/g,'');
  if(tel.length<10){ alert('Escribe un teléfono válido (10 dígitos).'); return; }
  window.open(`https://wa.me/52${tel}?text=${encodeURIComponent(texto)}`,'_blank');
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
