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
import { MODELOS_REDACCION, MODELOS_EXTRACCION } from './ia-nucleo.js';
// Nada con imagen sale hacia la red sin pasar por aquí: la funcion de
// Netlify no admite mas de 6 MB y la camara da 3-8. Ver ia-imagen.js.
import { prepararImagen, archivoADataUrl, ESCANEO_NORMAL } from './ia-imagen.js';
import {
  revisarYCorregirIA, cifrasAutorizadasIA,
} from './ia-guardrail.js';
// campoEscribir entra por import y no por `window.`: la oferta que lee el
// escáner se escribe desde aquí, y colgarla del global obligaría a que
// ia-mensajes.js ya se hubiera cargado. Un escritor que a veces no existe
// es un dato que a veces se pierde en silencio.
import { campoTexto, campoNum, camposRestaurar, camposLimpiar, campoEscribir } from './ia-campos.js';
// Los prompts de lectura por foto viven en ia-nucleo-escaneo.js: son
// puros y el servidor los sirve, para poder corregirlos con un
// despliegue el día que el PAX cambie una pantalla.
import { PAX_SCAN_PROMPT, SISTEMA_SCAN_PROMPT, WA_SCAN_PROMPT, PAX_PLAN_SCAN_PROMPT } from './ia-nucleo-escaneo.js';

// ── El prompt de escaneo, del servidor si se puede ───────────────────
// Pide el texto a Netlify; si no contesta en 6 segundos —o no contesta
// del todo— usa la copia que viaja en el APK. El escaneo nunca deja de
// funcionar por esto; lo único que se pierde es poder corregir la
// lectura con un despliegue.
//
// 6 segundos y no 12: esto es un paso PREVIO a la llamada real con la
// imagen, y sumarle 12 al escaneo se sentiría como que la app se
// quedó pensando.
// ── EL THINKING QUE NO CORRESPONDÍA AL MODELO ────────────────────────
// El escaneo de PAX y el del Sistema Regional mandaban SIEMPRE
// `thinkingConfig:{thinkingBudget:0}` — el parámetro de la familia 2.5 —
// aunque el modelo fuera gemini-3.1-flash-lite. La familia 3 usa
// `thinkingLevel`, no `thinkingBudget`. El escaneo de conversación sí
// distinguía; estos dos no, y eran justo los dos que se copiaron sin
// revisar cuando se subió de modelo.
//
// No tengo confirmado si Google lo rechaza con un 400 o simplemente lo
// ignora — y esa duda es exactamente la razón de arreglarlo: mandar un
// parámetro de otra generación es un fallo que, si truena, truena
// SIEMPRE y sin decir por qué.
//
// Vive en una sola función para que la próxima subida de modelo se
// haga en un sitio y no en cinco.
function _cfgEscaneo(modelo, tokens){
  const esGemini3 = String(modelo).startsWith('gemini-3');
  return esGemini3
    ? {maxOutputTokens:tokens, temperature:0.1, thinkingConfig:{thinkingLevel:'MINIMAL'}}
    : {maxOutputTokens:tokens, temperature:0.1, thinkingConfig:{thinkingBudget:0}};
}

async function _promptEscaneo(cual, respaldo){
  try{
    const ctrl=new AbortController();
    // 12 s como TODOS los demás, no 6. El servidor tiene su propio tope
    // de 12 s para armar el prompt; cortarle a los 6 lo abortaba a mitad
    // de trabajo y Mensajes Directos caía al teléfono —o fallaba sin
    // motivo visible— justo cuando la señal iba lenta, que es cuando más
    // falta hace. Era el único de los nueve fuera de sitio.
    const reloj=setTimeout(()=>ctrl.abort(), 12000);
    const res=await fetchConTope(ARMAR_PROMPT_URL, {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
      body: JSON.stringify({tipo:'escaneo', cual, cliente:{}})
    }, 30000);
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
  BUILD_IA, TONOS_IA, SOLUCIONES_IA,
  EXTENSIONES_IA, GEMINI_PROXY_URL, ARMAR_PROMPT_URL,
  PRESIONES_V2, APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG,
  obtenerConsecuenciasIA, obtenerBloqueNoRepetirIA, leerNumeroManualIA,
  estiloAleatorioIA, bloqueVariedadIA, variedadRegistrarIA,
  guardarPrevMsgIA, _v2Lbl, bloqueHoyIA,
  agregarTurnoHistorialIA, obtenerBloqueHistorialIA, obtenerBloqueMisMensajesIA,
  importarTurnosHistorialIA, contarTurnosHistorialIA,
  borrarHistorialIA, leerContactoIA, guardarContactoIA,
  borrarContactoIA, ultimoMensajeClienteIA, calcularSaldoConvenioIA,
  fetchConTope,
  pedirFinalIA, finalDelServidorIA, revisionDelServidorIA, etiquetaRevisionIA,
} from './ia-mensajes.js';
// El motor de Mensajes Directos vive en ia-nucleo-dir.js: es puro y el
// servidor lo importa igual que el teléfono. Aquí queda solo lo que
// necesita navegador — los chips, el escaneo por foto y el envío.
import {
  RELACIONES_DIR2, MOTIVOS_DIR, obtenerCierreDir,
  construirTurnosFewShotDir, construirSystemPromptDirV2, construirBloqueDatosNegDir,
} from './ia-nucleo-dir.js';
import { construirSystemPromptV2IA, resolverSituacionV2, extensionDeV2,
         OBJETIVOS_V2, SITUACIONES_UNIFICADAS_V2, SIN_CONSECUENCIAS_V2,
         construirBloqueDatosIA, construirBloqueDatosRecadoIA,
         construirBloqueContextoIA, configGeneracionIA,
         leerRespuestaIA, pedirConEsperaIA } from './ia-nucleo.js';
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
    // ── SE COMPRIME ANTES DE TOCAR LA RED ────────────────────────
    // Antes iba el archivo TAL COMO SALE DE LA CÁMARA: 3–8 MB, contra
    // un tope de 6 MB en la función de Netlify, que ni siquiera llega a
    // invocarse por encima de eso. Ver la cabecera de ia-imagen.js.
    const img = await prepararImagen(await archivoADataUrl(file), ESCANEO_NORMAL);

    const MODELOS=MODELOS_EXTRACCION;
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const res=await fetchConTope(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({
             modelo,
             contents:[{parts:[
               {inline_data:{mime_type:img.mime, data:img.b64}},
               {text: await _promptEscaneo('pax', PAX_SCAN_PROMPT)}
             ]}],
             generationConfig:_cfgEscaneo(modelo, 500)
           })},
          60000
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
      calidadContacto: (ex.calidadContacto||'').trim(),
      // ── BUG REAL, NO TEÓRICO (encontrado v391) ─────────────────────
      // PAX_SCAN_PROMPT ya pide estos dos campos, y aplicarPaxDir() más
      // abajo ya tiene el código que los escribe en dir-oferta — pero
      // aquí nunca se copiaban de `ex`, así que ese bloque nunca se
      // disparaba. Una rama que nadie alcanza, del mismo tipo que ya
      // documenta este proyecto para permisos que se pierden en una
      // migración.
      ofertaLiteral: (ex.ofertaLiteral||'').trim() || null,
      solucionAutorizada: (ex.solucionAutorizada||'').trim() || null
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

  // ── LA OFERTA YA NO VIAJA DENTRO DEL DETALLE ──────────────────────
  // Iba con las demás notas a `dir-detalle`, que se convierte en
  // [CONTEXTO DE CAMPO] — el bloque que ordena "PARAFRASEA, nunca cites
  // textual". O sea que lo único del PAX que TIENE que salir palabra por
  // palabra era justo lo que se mandaba a parafrasear, y sus cifras ni
  // siquiera se declaraban al guardrail. Ahora entra por su propio campo,
  // que lo lleva a [OFERTA AUTORIZADA POR PAX].
  if(p.ofertaLiteral){
    const nombreSol = p.solucionAutorizada ? String(p.solucionAutorizada)+': ' : '';
    campoEscribir('dir-oferta', nombreSol+p.ofertaLiteral);
  }

  if(elDetalle){
    const esNotaPax = l => /^Número de cliente \(PAX\):/.test(l.trim()) || /^Último pago registrado en PAX:/.test(l.trim()) || /^Solución autorizada por PAX/.test(l.trim());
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

// ── ESCANEO de "Planes de pago" (PAX) para el campo OFERTA de la hoja
// nativa Mensaje — sirve tanto a ia-oferta (cliente de la base) como a
// dir-oferta (Mensajes Directos), porque las dos comparten la MISMA
// clave de esquema ('oferta') y la MISMA pantalla nativa. Ver el evento
// 'msgFoto' en index.html: Kotlin ya compone el dataUrl (CamaraSheet +
// leerComoDataUrl), así que aquí no hace falta archivoADataUrl().
//
// Cinco campos planos → un texto legible, sin mencionar lo que esté en
// 0: un plan de una sola exhibición no tiene "semanal" que citar.
function _formatearOfertaPax(p){
  const partes=[];
  if(p.inicial) partes.push(`inicial $${p.inicial}`);
  if(p.semanal && p.plazo) partes.push(`$${p.semanal} semanales por ${p.plazo} semanas`);
  if(p.promocion) partes.push(`promoción $${p.promocion}`);
  if(p.total) partes.push(`total a pagar $${p.total}`);
  const nombre = p.nombrePlan ? String(p.nombrePlan)+': ' : '';
  return nombre + partes.join(', ');
}

/**
 * Lee una foto de "Planes de pago" (PAX) YA COMO DATA URL —la manda
 * Kotlin, ver alPedirFoto() en MensajeSheet.kt— y devuelve el texto
 * armado para el campo oferta, o lanza con un mensaje que el gestor
 * pueda leer.
 *
 * CRÍTICO igual que escanearPaxDir: si Gemini no está seguro de una
 * cifra, el prompt le pide null, y aquí un campo null simplemente no
 * entra en el texto — nunca se completa a mano ni se adivina del lado
 * de JS. Lo que sale de aquí es un BORRADOR: cae en el campo de texto
 * de la hoja nativa, editable, y el gestor lo revisa antes de tocar
 * Enviar — igual que si lo hubiera tecleado él.
 */
window.escanearOfertaPaxMensaje = async function(dataUrl){
  if(!dataUrl) throw new Error('sin imagen');
  const img = await prepararImagen(dataUrl, ESCANEO_NORMAL);

  const MODELOS=MODELOS_EXTRACCION;
  let data=null, lastErr=null;
  for(const modelo of MODELOS){
    try{
      const res=await fetchConTope(
        GEMINI_PROXY_URL,
        {method:'POST', headers:{'Content-Type':'application/json'},
         body:JSON.stringify({
           modelo,
           contents:[{parts:[
             {inline_data:{mime_type:img.mime, data:img.b64}},
             {text: await _promptEscaneo('paxPlan', PAX_PLAN_SCAN_PROMPT)}
           ]}],
           generationConfig:_cfgEscaneo(modelo, 300)
         })},
        60000
      );
      const json=await res.json();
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
    if(m){ try{ ex=JSON.parse(m[0]); }catch(err){ window._traza && window._traza("ia-directos/ofertaPax", err); } }
  }
  if(!ex) throw new Error('La respuesta no vino en JSON válido, intenta con otra foto.');

  const dig=v=>{ const n=parseFloat(String(v==null?'':v).replace(/[^\d.]/g,'')); return (isFinite(n)&&n>=0)?Math.round(n):null; };
  const p = {
    nombrePlan: (ex.nombrePlan||'').trim() || null,
    inicial: dig(ex.inicial),
    semanal: dig(ex.semanal),
    promocion: dig(ex.promocion),
    plazo: dig(ex.plazo),
    total: dig(ex.total)
  };
  const formateada = _formatearOfertaPax(p);
  if(!formateada.trim()) throw new Error('No se leyó ningún dato del plan, intenta con otra foto.');
  return formateada;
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
    // ── SE COMPRIME ANTES DE TOCAR LA RED ────────────────────────
    // Antes iba el archivo TAL COMO SALE DE LA CÁMARA: 3–8 MB, contra
    // un tope de 6 MB en la función de Netlify, que ni siquiera llega a
    // invocarse por encima de eso. Ver la cabecera de ia-imagen.js.
    const img = await prepararImagen(await archivoADataUrl(file), ESCANEO_NORMAL);

    const MODELOS=MODELOS_EXTRACCION;
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const res=await fetchConTope(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({
             modelo,
             contents:[{parts:[
               {inline_data:{mime_type:img.mime, data:img.b64}},
               {text: await _promptEscaneo('sistema', SISTEMA_SCAN_PROMPT)}
             ]}],
             generationConfig:_cfgEscaneo(modelo, 500)
           })},
          60000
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
    // ── EL PEOR CASO DE TODOS ────────────────────────────────────
    // Aquí no va UNA foto, van tres o cuatro capturas de pantalla. Sin
    // comprimir eran 4-6 MB cada una: la petición se pasaba del tope de
    // Netlify con la segunda imagen y no llegaba a invocarse siquiera.
    const imagenes=[];
    let kbTotal=0;
    for(const f of files){
      const img = await prepararImagen(await archivoADataUrl(f), ESCANEO_NORMAL);
      kbTotal += img.kb;
      imagenes.push({inline_data:{mime_type:img.mime, data:img.b64}});
    }
    if(kbTotal > 3000){
      throw new Error(`Son ${files.length} capturas y juntas pesan ${Math.round(kbTotal/1024*10)/10} MB, más de lo que admite el servidor. Manda menos capturas por vez (dos o tres).`);
    }

    const MODELOS=MODELOS_EXTRACCION;
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const genCfg = _cfgEscaneo(modelo, 2500);
        const res=await fetchConTope(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'},
           body:JSON.stringify({
             modelo,
             contents:[{parts:[...imagenes, {text: await _promptEscaneo('chat', WA_SCAN_PROMPT)}]}],
             generationConfig:genCfg
           })},
          45000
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
// LOS VALORES POR OMISIÓN TIENEN QUE ESTAR EN EL CATÁLOGO QUE PINTA LOS
// CHIPS. 'puerta' y 'pago' son de ESCENAS_DIR2/RESULTADOS_DIR2, las tablas
// que este panel dejó de usar en v253: al abrir la pantalla ninguna de las
// dos filas tenía chip activo, y el árbitro caía a su respaldo. Salía
// 'visita'/'hoy' por accidente, no por decisión — y el gestor no veía
// marcado lo que el motor iba a usar.
const V2D_DEF = { escena:'visita', resultado:'hoy', relacion:'deudor', presion:'suave' };
let V2D = {...V2D_DEF};
function renderPanelDir2(){
  try{
  const cont=document.getElementById('dir2-panel'); if(!cont) return;
  cont.innerHTML =
    _v2Lbl('¿Qué está pasando?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${SITUACIONES_UNIFICADAS_V2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.escena?' active':''}" onclick="window.v2dSet('escena','${o.v}')">${o.l}</button>`).join('')}</div>`+
    // v312: fila del objetivo retirada, igual que en la ficha. V2D.resultado
    // se sigue escribiendo desde _msgLibre para que el árbitro reciba un
    // valor válido; lo que se quita es el mando que no mandaba.
    _v2Lbl('¿Quién es?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${RELACIONES_DIR2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.relacion?' active':''}" onclick="window.v2dSet('relacion','${o.v}')">${o.l}</button>`).join('')}</div>`+
    _v2Lbl('Presión')+`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px">${PRESIONES_V2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2D.presion?' active':''}" onclick="window.v2dSet('presion','${o.v}')">${o.l}</button>`).join('')}</div>`+
    `<div style="font-size:11px;color:var(--muted);margin-bottom:8px">Panel v2 · diseño nuevo: la ESCENA reemplaza al motivo, el RESULTADO define el cierre, y la presión decide tono y advertencias. De arriba solo se usan: nombre, teléfono, monto/semanas (PAX), detalle y extensión.</div>`;
  camposRestaurar();   // el panel se re-pinta a cada chip; sin esto se pierde lo tecleado arriba
  }catch(e){ console.error('[ConvAU renderPanelDir2]', e); }
}
window.v2dSet = function(k,v){
  V2D[k]=v;
  // Cambiar de situación puede invalidar el objetivo puesto: se reencaja
  // con el mismo árbitro que arma el prompt, o el chip marcado deja de
  // ser el que se usa.
  V2D.resultado = resolverSituacionV2({etapa:V2D.escena, objetivo:V2D.resultado}).objetivoEf;
  renderPanelDir2();
};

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
  // Aquí se calculaban motivoObj, tonoObj y alternativaInstr. Ninguna
  // llegaba al prompt desde v253: el constructor unificado recibe _arbD,
  // _presD y _solD. motivoObj sí llegaba al TURNO DE EJEMPLO, y como venía
  // de _dirMotivo —que la pantalla nativa no escribe— le enseñaba al modelo
  // una situación distinta de la que le ordenaba el prompt.

  // ── EL CAMPO DE LÍNEAS EXACTAS NO LLEGABA AL PROMPT ──────────────
  // Aquí se armaba `extensionInstr` con lo que el gestor tecleó y NADIE lo
  // leía: el constructor de abajo se armaba su propia cadena a partir de
  // _extD. Tecleabas 5 y el prompt seguía pidiendo "4 a 6 líneas".
  //
  // Y la cadena de aquí usaba además la extensión CRUDA (_dirExtension) en
  // vez de la efectiva del árbitro, así que de haberse usado se habría
  // saltado el piso de la notificación formal.
  //
  // Se arma junto a _extD, que es donde está el dato bueno, y con la misma
  // regla que la ficha: las líneas exactas ganan sobre la extensión.
  const lineasCustom=campoNum('dir-lineas-custom');

  const nombreGestor=(localStorage.getItem('nombreGestor')||'').trim();
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // Monto y días de atraso: opcionales y disponibles para cualquier motivo. Solo se pasan
  // al modelo si el usuario los llenó (a mano o por el escaneo PAX). Nunca se inventan ni se calculan.
  const montoManual=leerNumeroManualIA('dir-monto');   // lector robusto: "1,500"/"$800" → número
  const diasManual=leerNumeroManualIA('dir-dias');
  // ── EL ATRASO NO ENTRA DONDE NO SE AFIRMA EL IMPAGO ──────────────
  // El servidor ya lo filtraba (`o.etapa !== 'seguimiento'`) y el respaldo
  // del teléfono no: escribía `dias_de_atraso: 12` en "No sé si ya pagó",
  // que es LA situación cuya premisa es que no sabes si el cliente pagó.
  // Medido en el diferencial: mismo caso, dos mensajes, y el del teléfono
  // afirmaba un impago que el del servidor no afirmaba.
  const diasEfectivos = (V2D.escena!=='seguimiento' && diasManual>0) ? diasManual : 0;
  // Los dos numeros viajan en el bloque de datos que se arma mas abajo,
  // con construirBloqueDatosIA y unidad 'dias' — el mismo que arma el
  // servidor. Aqui habia un [DATOS ADICIONALES] hecho a mano que no se
  // usaba en ninguna parte.

  // Toda la herramienta es de negociación/convencimiento: todos los clientes son deudores y en
  // todos se busca que quieran pagar. El motivo solo aporta CONTEXTO (por qué se contacta), no
  // decide si el mensaje negocia — siempre negocia.
  // ── LA CASILLA "INCLUIR ADVERTENCIAS" NO ESTÁ CONECTADA ──────────
  // Aquí se leía `_dirIncluirConsecuencias` para armar un bloque que el
  // constructor nunca recibía: quien decide si el mensaje puede advertir
  // algo es `_presD.consecOn`, o sea el chip de PRESIÓN del panel v2 (ver
  // el objeto de abajo). La casilla existe, se pinta y se puede marcar —
  // y no cambia una sola palabra del mensaje.
  //
  // No se arregla aquí porque no es un fallo de código sino una decisión
  // pendiente: o la casilla se retira, o la presión deja de mandar sobre
  // ella. Se deja el estado y su interruptor intactos, y fuera el cálculo
  // que engañaba al que leyera esto.
  // ═ PANEL v2: Presión decide tono+advertencias; alternativa fija en abono (abridor universal);
  //   Relación desvía el mensaje entero cuando el destinatario es una referencia ═
  // bloqueCierre salía de obtenerCierreDir() y tampoco llegaba: el cierre
  // lo manda el objetivo, vía _objD.cierre.
  // ── EL RECADO TIENE SU PROPIO CAJÓN, TAMBIÉN AQUÍ (v327) ─────────
  // v326 le dio uno a la ficha y este camino se quedó atrás. Con 'dir'
  // pasaban las dos cosas, y las dos mal: al recado se le enseñaban
  // como fórmulas quemadas las aperturas de los mensajes al DEUDOR —que
  // abren por otro motivo y no le dicen nada— y sus propias aperturas
  // quedaban guardadas encima de las del deudor.
  //
  // Es el mismo espacio 'recado' que usa la ficha, a propósito: los
  // recados salen del mismo teléfono y quien los recibe no sabe por
  // qué pantalla se escribieron. Una sola bolsa para todos.
  const _esRecadoVar = (V2D.relacion === 'referencia');
  const bloqueVariedadD = bloqueVariedadIA(_esRecadoVar ? 'recado' : 'dir');
  // Anti-repetición para contactos de campo recurrentes, con clave por teléfono (no hay
  // cliente en DB). Reusa los helpers genéricos de la ficha.
  const _dirTel10 = telefono.replace(/\D/g,'').slice(-10);
  const bloqueNoRepetirDir = obtenerBloqueNoRepetirIA('dir:'+_dirTel10, 'directo');
  // Memoria de conversación por número (misma llave que la ficha de cliente, ver claveHistorialIA):
  // el ida-y-vuelta real da coherencia, y los mensajes ya enviados se prohíben como fórmulas quemadas.
  guardarContactoDesdeFormulario(_dirTel10); // lo capturado queda recuperable por teléfono
  const _claveHistDir = 'tel:'+_dirTel10;
  const bloqueMisMensajesDir = obtenerBloqueMisMensajesIA(_claveHistDir);
  // ── LA ROTACIÓN DE PALANCAS ESTABA MUERTA POR EL CAMINO NORMAL ───
  // Se leían para el respaldo y NO se mandaban en `memoria`, así que el
  // servidor —que es quien contesta casi siempre— sorteaba con la bolsa
  // completa. Y las que sí se guardaban como gastadas eran las del
  // teléfono, que nadie había usado. Medido: con la memoria puesta, la
  // palanca repetida cae 57–60%; sin ella, no cae nada.
  // Y las palancas igual: por teléfono para el deudor, en la bolsa común
  // para el recado. Ver la nota de arriba y la de ia-mensajes.js.
  const _claveVarD = _esRecadoVar ? 'recado' : _claveHistDir;
  const _palancasGastadasDir = (window.leerPalancasGastadasIA ? window.leerPalancasGastadasIA(_claveVarD) : []);

  // ── AQUÍ VIVÍA EL BLOQUE DEL PANEL v2 DE DIRECTOS (v297: retirado) ──
  // Traducía V2D.escena con ESCENAS_DIR2 y V2D.resultado con
  // RESULTADOS_DIR2. Desde v253 la pantalla escribe en V2D.escena los
  // valores de SITUACIONES_V2 ('visita', 'seguimiento', 'notificacion'),
  // que esa tabla no contiene: el `find` caía SIEMPRE al respaldo
  // —'Estoy en su puerta y no abren'— y todo lo que calculaba lo pisaba
  // después el camino unificado de abajo. La única salida que sobrevivía
  // era motivoObj, y por ahí se colaba al turno de ejemplo.
  //
  // `bloqueDestinatario` se calculaba y no se usaba: el bloque del
  // destinatario lo pone el constructor a partir de `relacion`.
  // ── v253: UN SOLO MOTOR ────────────────────────────────────────
  // Hasta v252 esto tenía constructor propio (construirSystemPromptDirV2)
  // y vocabulario propio (Motivo/Tono) para el MISMO trabajo que la
  // ficha: escribirle a un deudor. El gestor no podía saber cuál de los
  // dos estaba usando, y los mensajes salían distintos sin motivo.
  //
  // Ahora pasa por construirSystemPromptV2IA, igual que la ficha. Lo
  // único que cambia es que aquí no hay expediente: sinCuenta declara
  // que no hay número de cliente, y el constructor deja de pedir un dato
  // que no existe en vez de dejar que el modelo lo invente.
  const _arbD = resolverSituacionV2({
    etapa: V2D.escena, objetivo: V2D.resultado,
    presion: V2D.presion, extension: _dirExtension
  });
  const _presD = PRESIONES_V2.find(x=>x.v===_arbD.presionEf) || PRESIONES_V2[1];
  const _objD  = OBJETIVOS_V2.find(x=>x.v===_arbD.objetivoEf) || OBJETIVOS_V2[0];
  const _solD  = SOLUCIONES_IA.find(x=>x.v===_dirSolucion) || SOLUCIONES_IA[0];
  // La EFECTIVA, no la elegida: la notificación formal declara piso de
  // extensión y este camino lo ignoraba, igual que lo ignoraba la ficha.
  const _extD  = extensionDeV2(EXTENSIONES_IA, _arbD.extensionEf) || EXTENSIONES_IA[1];
  const _extInstrD = (lineasCustom>0)
    ? `El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom===1?'':'s'} (ni más ni menos).`
    : `El mensaje debe tener ${_extD.instr}.`;
  const _cuentaD = String(campoTexto('dir-cuenta')||'').trim();
  // La oferta autorizada del PAX. El constructor la convierte en
  // [OFERTA AUTORIZADA POR PAX] y decide su forma según si el mensaje es
  // corto, si es documento y si puede afirmar el adeudo — igual que en la
  // ficha. Aquí solo se lee y se pasa: quien sabe cómo se escribe es el
  // constructor, no la pantalla.
  const _ofertaD = String(campoTexto('dir-oferta')||'').trim();

  const systemPrompt = construirSystemPromptV2IA({
    etapaObj: _arbD.etapaObj,
    tonoObj: {v:'presion-'+_presD.v, l:_presD.l, instr:_presD.tono},
    solucionObj: _solD,
    extensionInstr: _extInstrD,   // líneas exactas si las hay; si no, la del árbitro
    horaLimiteLinea: '',
    nombreGestor, firmaTelLinea,
    incluirMonto: montoManual>0,
    // Sin expediente no hay historial del que sacar perfil de pago, y la
    // notificación formal lo veta aunque lo hubiera (_arbD.perfilOff).
    perfilPago: null,
    // v386: diasEfectivos ya está en DÍAS (este campo, a diferencia del de
    // la ficha, siempre pide días — ver la nota junto a su declaración),
    // así que viaja tal cual: es lo que obtenerConsecuenciasIA usa para
    // escalonar 'notificacion'/'ultima' por días de atraso.
    bloqueConsecuencias: _presD.consecOn
      ? obtenerConsecuenciasIA(_arbD.sit.consec || _arbD.sit.v, diasEfectivos)
      : SIN_CONSECUENCIAS_V2,
    bloqueAvance: '',
    bloqueNoRepetir: bloqueNoRepetirDir,
    // Se calculaban y se tiraban desde v253: el constructor no tenía
    // ranura. La clave es el teléfono, que aquí es el único identificador.
    bloqueMisMensajes: bloqueMisMensajesDir,
    palancasGastadas: _palancasGastadasDir,
    bloqueVariedad: bloqueVariedadD,
    bloqueContexto: construirBloqueContextoIA(detalle),
    // ── LA MISMA NOTA, LEÍDA COMO DETALLES DEL RECADO ────────────────
    // Esta pantalla no tiene campo propio de referencia —tampoco captura
    // su nombre— así que «Detalles a saber» es la única nota que hay. En
    // un recado ese texto entra MUDO por bloqueContexto, o sea que hasta
    // ahora no cambiaba nada y no lo decía.
    //
    // Se manda también como notaRecado para que el constructor le saque
    // señales. El texto sigue sin viajar: leerNotaRecadoIA devuelve
    // directivas, nunca palabras de la nota. Y va aquí y no solo en la
    // ficha porque el mismo recado escrito desde dos pantallas tiene que
    // salir igual: quien lo recibe no sabe por cuál se escribió.
    notaRecado: _esRecadoVar ? detalle : '',
    // Texto crudo, no bloque armado: es el constructor quien conoce la
    // extensión efectiva y la situación, y por tanto cómo tiene que caer.
    oferta: _ofertaD,
    cierreInstr: _objD.cierre,
    esLargo: (lineasCustom>0) ? (lineasCustom>=7)
           : (_arbD.extensionEf==='detallado' || _arbD.extensionEf==='largo'),
    relacion: V2D.relacion,
    sinCuenta: !_cuentaD
  });

  // ── EL RESUMEN DE CASO SE FUE CON LOS TURNOS ─────────────────────
  // `resumenCaso` existía para encabezar los ejemplos few-shot de Directos
  // ("Genera el mensaje. (situación: …; presión: …)"). Sin esos turnos ya
  // no tiene destino, y sus dos etiquetas —extLabelCaso, altLabelCaso—
  // tampoco. Se quitan enteras: una variable calculada que nadie lee es
  // exactamente lo que hizo perder una semana ampliando pools que no
  // llegaban al prompt.
  // ── EL RESPALDO NO ARMABA EL MISMO PROMPT QUE EL SERVIDOR ────────
  // Iba `construirTurnosFewShotDir(resumenCaso)`: los ejemplos de la epoca
  // v1 de Directos, en el registro descartado ("le caigo", "se lo checo",
  // "que le queda mejor, manana o tarde", "ando por su zona hasta las
  // seis"), y con el vocabulario `motivo:`/`tono formal` que se retiro en
  // v253. El system prompt de esta misma peticion dice "el momento es HOY,
  // el dia no se negocia" y ahi al lado le ensenaba lo contrario. Entre lo
  // que se le dice y lo que se le ensena, copia lo que se le ensena.
  //
  // Y peor: los turnos NO llevaban ningun dato. `bloqueDatosAdicionales`
  // —el monto y los dias que tecleo el gestor, o que leyo el escaner del
  // PAX— se calculaba veinte lineas mas arriba y no se usaba en ningun
  // sitio. Mientras tanto el prompt ordena "si [DATOS_CLIENTE] trae
  // monto_en_atraso, ESCRIBELO tal cual". No habia [DATOS_CLIENTE]: el
  // modelo tenia la orden de escribir una cifra y ninguna cifra que
  // escribir, que es la puerta por la que se inventa uno.
  //
  // Ahora el respaldo manda exactamente lo que manda el servidor: el
  // bloque de datos, con el atraso en DIAS, que es lo que pide el campo.
  const _cliLibre = { nombre, numCliente:_cuentaD };
  // ── EL RECADO A UNA REFERENCIA NO RECIBE EL EXPEDIENTE ─────────
  // Mismo motivo que en la ficha: numero_cliente, monto_en_atraso y
  // dias_de_atraso no pueden salir hacia un tercero, y la forma de que
  // no salgan es no mandárselos. Aquí `nombre` es la persona a la que
  // BUSCAS, no quien recibe — ver la pista del campo en index.html.
  const _esRecadoD = (V2D.relacion === 'referencia');
  const userPrompt = _esRecadoD
    ? construirBloqueDatosRecadoIA(_cliLibre, firmaTelLinea, nombreGestor)
    : construirBloqueDatosIA(
        _cliLibre, 0, montoManual, telefono, nombreGestor,
        montoManual > 0, diasEfectivos, 'dias'
      );
  const turnosFewShot = [{role:'user', parts:[{text:userPrompt}]}];
  if(window.guardarPalancasGastadasIA)
    window.guardarPalancasGastadasIA(_claveVarD, construirSystemPromptV2IA.ultimasPalancas || []);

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
    let _srvSys='', _srvUser='';   // los prompts reales, si contesto el servidor
    let _srvFinal=null;            // v417: el texto ya revisado por el servidor
    if(_iaPanelV2){
      try{
        const ctrl=new AbortController();
        const reloj=setTimeout(()=>ctrl.abort(), 12000);
        const resS=await fetchConTope(ARMAR_PROMPT_URL, {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
          body: JSON.stringify({
            tipo:'cobranza',
            cliente:{ nombre, numCliente:(campoTexto('dir-cuenta')||'').trim() },
            opciones:{
              // ── LA VARIANTE IBA UN NIVEL MAS ARRIBA ──────────────
              // Estaba junto a `tipo`, y armar-prompt.mjs la lee de
              // `entrada.opciones.variante`. Nunca llegaba: caia en 'ficha'.
              //
              // Lo que eso hacia, medido: esta pantalla pide DIAS de atraso
              // y 'ficha' etiqueta el dato como SEMANAS. El gestor tecleaba
              // 12 y al cliente se le describian 12 semanas — casi tres meses
              // de atraso inventados, en un mensaje oficial. El arreglo ya
              // estaba escrito en el servidor desde v253; le faltaba que
              // alguien encendiera el interruptor.
              variante:'libre',
              nombre, nombreGestor, firmaTel:firmaTelLinea,
              // El servidor arma `telefonos_contacto` con esto y no venia:
              // el mensaje del servidor salia sin el telefono de contacto y
              // el del telefono con el. Dos mensajes distintos por pantalla.
              telefono,
              etapa:V2D.escena, objetivo:V2D.resultado,
              tono:V2D.presion, relacion:V2D.relacion,
              solucion:_dirSolucion, extension:_dirExtension,
              lineas:(lineasCustom>0?lineasCustom:0),
              contexto:detalle, incluirMonto:montoManual>0,
              // v327: el servidor es el camino normal en las cuatro
              // pantallas. Sin esta línea, los detalles del recado solo
              // harían algo cuando fallara la red.
              notaRecado: _esRecadoVar ? detalle : '',
              // Sin esto el servidor armaba el mensaje SIN la oferta y el
              // teléfono con ella: dos mensajes distintos según quién
              // contestara, y el que se enviaba casi siempre era el del
              // servidor. armarCobranza ya tenía la ranura desde v309.
              oferta:_ofertaD,
              montoManual, atraso:diasEfectivos,
              sinCuenta:!String(campoTexto('dir-cuenta')||'').trim()
            },
            memoria:{
              noRepetir:bloqueNoRepetirDir, variedad:bloqueVariedadD,
              // `historial` NO viaja: armarCobranza no tiene ranura para él
              // —solo la tienen los dos armadores de negociación— así que
              // se mandaba y se descartaba en el servidor. Lo que sí se usa
              // contra la repetición es misMensajes.
              misMensajes:bloqueMisMensajesDir,
              palancasGastadas:_palancasGastadasDir
            },
            ...pedirFinalIA()
          })
        }, 30000);
        clearTimeout(reloj);
        const js=await resS.json();
        if(js && js.gemini && !js.gemini.error){
          data=js.gemini; viaServidor=true;
          if(typeof js.systemPrompt==='string' && js.systemPrompt) _srvSys=js.systemPrompt;
          if(typeof js.userPrompt==='string' && js.userPrompt) _srvUser=js.userPrompt;
          // Las que de verdad usó el prompt que escribió el mensaje. Sin
          // esto se guardaban las del respaldo, que no llegó a usarse.
          // Mismo arreglo que ya tenía la ficha.
          if(Array.isArray(js.palancas) && window.guardarPalancasGastadasIA)
            window.guardarPalancasGastadasIA(_claveHistDir, js.palancas);
          _srvFinal = await finalDelServidorIA(js);
        }
        else if(js && js.gemini && js.gemini.error) lastErr=js.gemini.error;
        else if(js && js.error) lastErr=js.error;
      }catch(e){
        lastErr={message:'servidor: '+String((e && e.message) || e)};
      }
    }

    const MODELOS=MODELOS_REDACCION;
    for(const modelo of (data ? [] : MODELOS)){
      try{
        // Iba con maxOutputTokens 2000 cuando el servidor manda 3000 para el
        // mismo mensaje. Esta pantalla genera notificaciones formales de doce
        // renglones: por el respaldo del teléfono se cortaban antes.
        const genCfg = configGeneracionIA('cobranza', modelo);
        // Una cuota llena no es un fallo definitivo: es un fallo con hora.
        // El 429 no lo provoca el contenido sino el reloj, asi que el
        // reintento repite la MISMA peticion. Ver pedirConEsperaIA en
        // ia-nucleo.js: antes, el `continue` de abajo avanzaba al
        // siguiente modelo de una lista de UNO y se rendia al instante.
        const _cuerpoIA=JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:turnosFewShot, generationConfig:genCfg});
        const json=await pedirConEsperaIA(async ()=>{
          const res=await fetchConTope(
            GEMINI_PROXY_URL,
            {method:'POST', headers:{'Content-Type':'application/json'}, body:_cuerpoIA},
            30000
          );
          return await res.json();
        }, {avisar:(ms,i)=>{ window._iaAvisar && window._iaAvisar('Cuota del modelo llena · reintento '+i+' en '+(ms/1000)+' s'); }});
        if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    // El orden importa, y estaba al reves: el throw por texto vacio iba
    // ANTES de mirar finishReason, asi que el aviso de corte por tokens
    // no se ejecutaba NUNCA en el caso grave (sin texto) y solo salia en
    // el leve (texto a medias). leerRespuestaIA mira primero POR QUE no
    // hay texto. Y un bloqueo del filtro, que antes llegaba como
    // "Respuesta vacia, intenta de nuevo", ahora se llama por su nombre.
    const _r=leerRespuestaIA(data);
    // Con el texto del servidor, la memoria recibe la PRIMERA vuelta, como aquí.
    let texto=_srvFinal ? _srvFinal.textoPrimero : _r.texto;
    if(!texto) throw new Error(_r.motivo);
    const cortado = _srvFinal ? _srvFinal.cortado : _r.cortado;

    guardarPrevMsgIA('dir:'+_dirTel10, 'directo', texto); // memoria anti-repetición por teléfono
    variedadRegistrarIA(_esRecadoVar ? 'recado' : 'dir', texto);
    // Guardrail (ia-guardrail.js) — modo reporte: no bloquea, solo anota.
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    const _cifrasRecadoD = cifrasAutorizadasIA(firmaTelLinea, telefono);
    // v417: la revisión del servidor, si llegó completa; si no, la de aquí.
    const _rev = _srvFinal ? revisionDelServidorIA(_srvFinal) : await revisarYCorregirIA(texto, {contexto:'directos', relacion:V2D.relacion,
                                       // La oferta capturada AUTORIZA cifras por sí sola, igual que
                                       // en la ficha: el interruptor de monto habla del atraso, no
                                       // de lo que aprobó el dispositivo.
                                       permitirCifras: _esRecadoD ? _cifrasRecadoD.length>0 : (montoManual>0 || !!_ofertaD),
                                       // Y el control de pegado, que sin la nota no se puede hacer:
                                       // el prompt le prohíbe transcribirla, pero una prohibición en
                                       // el prompt es una preferencia, no un control.
                                       notaOferta:_esRecadoD?'':_ofertaD,
                                       // Iba solo el monto. Faltaban el número de cuenta —que el
                                       // prompt ORDENA escribir cuando existe— y los días. La ficha
                                       // y el Centro de envío ya pasaban los suyos; ésta no, y el
                                       // guardrail marcaba como inventada una cifra que él mismo pidió.
                                       // Las de la oferta, por el mismo motivo: el prompt le ORDENA
                                       // citarlas tal cual.
                                       cifrasEsperadas: _esRecadoD ? _cifrasRecadoD : cifrasAutorizadasIA(montoManual, diasEfectivos, _cuentaD, _ofertaD)}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt),
                       contents:(_srvUser?[{role:'user',parts:[{text:_srvUser}]}]:turnosFewShot),
                       genCfg:configGeneracionIA('cobranza', MODELOS_REDACCION[0]),
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    const dbgDir=document.getElementById('dir-debug-linea');
    if(dbgDir) dbgDir.textContent = `${gr.resumen} · ${BUILD_IA} · ${viaServidor?'servidor':'teléfono'}${etiquetaRevisionIA(!!_srvFinal)}${_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):''} · ${_iaPanelV2?('panel v2 · '+V2D.escena+'→'+V2D.resultado+' · '+(V2D.relacion==='referencia'?'RECADO · ':'')+V2D.presion+' · '):''}manual leído: ${montoManual>0?'$'+montoManual:'—'} · días: ${diasManual>0?diasManual:'—'}`;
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
    let _srvFinal=null;            // v417: el texto ya revisado por el servidor
    try{
      const ctrl=new AbortController();
      const reloj=setTimeout(()=>ctrl.abort(), 12000);
      const resS=await fetchConTope(ARMAR_PROMPT_URL, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
        body: JSON.stringify({
          tipo:'negociacionDirecta',
          cliente:{},
          opciones:{ nombre, dijo, extension:_dirNegExtension, incluirMonto, monto:montoNum },
          memoria:{
            noRepetir:obtenerBloqueNoRepetirIA('dir:'+tel10, 'negociacion'),
            variedad:bloqueVariedadIA('neg'),
            historial:bloqueHistorial
          },
          ...pedirFinalIA()
        })
      }, 30000);
      clearTimeout(reloj);
      const js=await resS.json();
      if(js && js.gemini && !js.gemini.error){
        data=js.gemini; viaServidor=true; modeloUsado='servidor';
        _srvFinal = await finalDelServidorIA(js);
      }
      else if(js && js.gemini && js.gemini.error) lastErr=js.gemini.error;
      else if(js && js.error) lastErr=js.error;
    }catch(e){
      lastErr={message:'servidor: '+String((e && e.message) || e)};
    }

    const MODELOS=MODELOS_REDACCION;
    for(const modelo of (data ? [] : MODELOS)){
      try{
        const genCfg = configGeneracionIA('negociacionDirecta', modelo);
        // Una cuota llena no es un fallo definitivo: es un fallo con hora.
        // El 429 no lo provoca el contenido sino el reloj, asi que el
        // reintento repite la MISMA peticion. Ver pedirConEsperaIA en
        // ia-nucleo.js: antes, el `continue` de abajo avanzaba al
        // siguiente modelo de una lista de UNO y se rendia al instante.
        const _cuerpoIA=JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{role:'user',parts:[{text:userPrompt}]}], generationConfig:genCfg});
        const json=await pedirConEsperaIA(async ()=>{
          const res=await fetchConTope(
            GEMINI_PROXY_URL,
            {method:'POST', headers:{'Content-Type':'application/json'}, body:_cuerpoIA},
            30000
          );
          return await res.json();
        }, {avisar:(ms,i)=>{ window._iaAvisar && window._iaAvisar('Cuota del modelo llena · reintento '+i+' en '+(ms/1000)+' s'); }});
        if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
        data=json; modeloUsado=modelo; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    // El orden importa, y estaba al reves: el throw por texto vacio iba
    // ANTES de mirar finishReason, asi que el aviso de corte por tokens
    // no se ejecutaba NUNCA en el caso grave (sin texto) y solo salia en
    // el leve (texto a medias). leerRespuestaIA mira primero POR QUE no
    // hay texto. Y un bloqueo del filtro, que antes llegaba como
    // "Respuesta vacia, intenta de nuevo", ahora se llama por su nombre.
    const _r=leerRespuestaIA(data);
    // Con el texto del servidor, la memoria recibe la PRIMERA vuelta, como aquí.
    let texto=_srvFinal ? _srvFinal.textoPrimero : _r.texto;
    if(!texto) throw new Error(_r.motivo);

    guardarPrevMsgIA('dir:'+tel10, 'negociacion', texto);
    variedadRegistrarIA('neg', texto);
    // Guardrail (ia-guardrail.js) — modo reporte.
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    // v417: la revisión del servidor, si llegó completa; si no, la de aquí.
    // Ojo: la de aquí corrige con SU prompt de sistema (otro sorteo); la del
    // servidor, con el que escribió el texto. Ver recetaDelTelefono.
    const _rev = _srvFinal ? revisionDelServidorIA(_srvFinal) : await revisarYCorregirIA(texto, {contexto:'negociacion', permitirCifras:incluirMonto}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:systemPrompt, contents:[{parts:[{text:userPrompt}]}],
                       genCfg:configGeneracionIA('negociacionDirecta', MODELOS_REDACCION[0]),
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    const dbg=document.getElementById('dir-neg-debug-linea');
    if(dbg) dbg.textContent = `${gr.resumen} · ${BUILD_IA} · negociación directa${etiquetaRevisionIA(!!_srvFinal)}${_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):''} · ${modeloUsado.replace('-preview','')} · ${incluirMonto?('monto $'+Math.round(montoNum)):'SIN cifras'} · historial: ${contarTurnosHistorialIA(clave)} turno(s)`;
    document.getElementById('dir-neg-preview').value=texto;
    document.getElementById('dir-neg-resultado').style.display='block';
    if(msgEl && (_srvFinal ? _srvFinal.cortado : _r.cortado)){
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
