// ═══════════════════════════════════════════════════════════════
// centro-envio.js — Centro de envío de WhatsApp (panel "Ajustes")
// Envío secuencial a la cartera del día, progreso persistido en localStorage
// (clave por fecha), siguiente contacto derivado dinámicamente del primer pendiente.
// Namespace interno _sms* (IDs internos sms-* para no colisionar con plantillas existentes).
// No es un generador con IA propia: reutiliza plantillas/lógica de mensaje ya generado.
// ES module. DB/VAR_CHIPS/estadoCliente/fmt/getHist/getList/refreshZonaSelects vienen
// del script principal vía puente window.X (ver index.html).
// ═══════════════════════════════════════════════════════════════

import { validarSalidaIA, revisarYCorregirIA, cifrasAutorizadasIA } from './ia-guardrail.js';
import { segundaVueltaIA } from './ia-shared.js';
import {
  TONOS_IA, ETAPAS_IA, EXTENSIONES_IA, GEMINI_PROXY_URL, ARMAR_PROMPT_URL,
  construirSystemPromptSmsIA,
  construirBloqueDatosIA, obtenerArgumentosIA, obtenerEjemploFewShotIA,
  obtenerConsecuenciasIA, obtenerSemillaVariabilidadIA, calcularSaldoConvenioIA
} from './ia-mensajes.js';

// ── CENTRO DE ENVÍO SMS (Ajustes) ──────────
// El envío directo por Worker/gateway quedó reemplazado por exportación a CSV
// (botón "Exportar CSV"), a petición del usuario. Esta URL ya NO se usa en ningún
// flujo activo — se deja aquí solo por si se reactiva el envío directo más adelante.
const SMS_PROXY_URL = 'https://purple-king-ffce.spacingangel-12.workers.dev/'; // inactivo

let _smsSeleccion = new Set();   // fbKeys seleccionados
let _smsFuente = 'ia';           // 'ia' | 'plantilla'
let _smsEtapa = 'visita';
let _smsTono = 'formal';
let _smsExtension = 'normal';
let _smsMensajes = {};           // fbKey -> texto generado/editado
let _smsEstado = {};             // fbKey -> 'pendiente'|'error' (estado de generación, ya no de envío)
let _smsEnviados = new Set();    // fbKeys ya enviados hoy
let _smsOrden = [];              // orden de envío (fbKeys con mensaje generado)
let _smsAbiertoK = null;         // fbKey del último WhatsApp abierto y aún no marcado
let _smsFiltroZona = '';         // '' = todas las zonas; se resetea cada vez que se abre el panel

// ── Persistencia del avance ──
// Va a localStorage y no a memoria porque al abrir WhatsApp, Android puede matar la pestaña:
// el gestor regresa y, sin esto, perdería los mensajes ya generados y el avance del envío.
// La clave lleva la fecha para que el avance se reinicie solo al día siguiente.
function _smsLSKey(){ return 'smsProgreso_' + new Date().toLocaleDateString('es-MX'); }
function _smsGuardarProgreso(){
  try{
    localStorage.setItem(_smsLSKey(), JSON.stringify({
      seleccion:[..._smsSeleccion], mensajes:_smsMensajes, estado:_smsEstado,
      enviados:[..._smsEnviados], orden:_smsOrden, abiertoK:_smsAbiertoK,
      etapa:_smsEtapa, tono:_smsTono, extension:_smsExtension, fuente:_smsFuente
    }));
  }catch(e){ console.warn('No se pudo guardar el avance de envío:', e); }
}
function _smsCargarProgreso(){
  try{
    // limpiar avances de días anteriores
    const hoy=_smsLSKey();
    for(let i=localStorage.length-1;i>=0;i--){
      const k=localStorage.key(i);
      if(k && k.startsWith('smsProgreso_') && k!==hoy) localStorage.removeItem(k);
    }
    const raw=localStorage.getItem(hoy);
    if(!raw) return false;
    const d=JSON.parse(raw);
    _smsSeleccion=new Set(d.seleccion||[]);
    _smsMensajes=d.mensajes||{};
    _smsEstado=d.estado||{};
    _smsEnviados=new Set(d.enviados||[]);
    _smsOrden=d.orden||[];
    _smsAbiertoK=d.abiertoK||null;
    _smsEtapa=d.etapa||'visita';
    _smsTono=d.tono||'formal';
    _smsExtension=d.extension||'normal';
    _smsFuente=d.fuente||'ia';
    return Object.keys(_smsMensajes).length>0;
  }catch(e){ console.warn('No se pudo leer el avance de envío:', e); return false; }
}

// Misma definición de grupos que usa renderHoy (pendientes de hoy + ruta de hoy +
// vencidos de otros días, todos sin cobrar hoy). Solo lectura: no toca renderHoy.
// Cada cliente devuelto lleva _smsOrigen ('pendiente'|'ruta'|'vencido') solo para
// mostrar la etiqueta en el panel; no se guarda en Firebase ni se usa fuera de aquí.
function _smsPendientesHoy(){
  const ahora=new Date();
  const dowHoy=ahora.getDay();
  const DIAS_MAP={'Domingo':0,'Lunes':1,'Martes':2,'Miércoles':3,'Jueves':4,'Viernes':5,'Sábado':6};
  const fechaHoyStr=ahora.toLocaleDateString('es-MX');
  function cobradoHoy(c){
    const hist=window.getHist(c);
    return hist.some(h=>h.fecha===fechaHoyStr);
  }
  const lista=window.getList();
  const clientesHoy=lista.filter(c=>{
    const e=window.estadoCliente(c);
    if(e==='liquidado') return false;
    return DIAS_MAP[c.diaPago]===dowHoy;
  });

  const pendientes=clientesHoy.filter(c=>!cobradoHoy(c)&&window.estadoCliente(c)!=='ruta').map(c=>({...c,_smsOrigen:'pendiente'}));
  const rutas=clientesHoy.filter(c=>window.estadoCliente(c)==='ruta'&&!cobradoHoy(c)).map(c=>({...c,_smsOrigen:'ruta'}));
  const vencidos=lista.filter(c=>{
    const e=window.estadoCliente(c);
    return e==='vencido' && DIAS_MAP[c.diaPago]!==dowHoy;
  }).map(c=>({...c,_smsOrigen:'vencido'}));

  return [...pendientes, ...rutas, ...vencidos];
}

window.renderSmsPanel = function(){
  // Restaura el avance de hoy si existe (mensajes ya generados + envíos hechos).
  // Si no hay nada guardado, arranca limpio como antes.
  const hayProgreso = _smsCargarProgreso();
  if(!hayProgreso){
    _smsSeleccion = new Set();
    _smsMensajes = {};
    _smsEstado = {};
    _smsEnviados = new Set();
    _smsOrden = [];
    _smsAbiertoK = null;
  }
  document.getElementById('sms-envio-resumen').textContent='';

  _smsFiltroZona = ''; // arranca en "todas las zonas" cada vez que se abre el panel
  window.refreshZonaSelects(); // puebla sms-filtro-zona con ZONAS, igual que el resto de la app
  const selZona=document.getElementById('sms-filtro-zona'); if(selZona) selZona.value='';
  _smsRenderLista();

  // Chips de Etapa / Tono / Extensión (reusan ETAPAS_IA, TONOS_IA y EXTENSIONES_IA de arriba)
  _smsRenderChips();

  // Fuente (IA vs plantilla) — refleja lo restaurado
  document.getElementById('sms-fuente-ia').classList.toggle('active', _smsFuente==='ia');
  document.getElementById('sms-fuente-plantilla').classList.toggle('active', _smsFuente==='plantilla');
  document.getElementById('sms-opciones-ia').style.display = _smsFuente==='ia' ? 'block':'none';
  document.getElementById('sms-opciones-plantilla').style.display = _smsFuente==='plantilla' ? 'block':'none';

  // Chips de variables para la plantilla (reusa window.VAR_CHIPS ya definido arriba)
  const varCont=document.getElementById('sms-plantilla-vars');
  varCont.innerHTML = window.VAR_CHIPS.map(c=>
    `<button type="button" onclick="window.smsInsertarVariable('${c.v}')" style="background:var(--blue-bg);border:1.5px solid var(--blue);border-radius:14px;padding:4px 10px;font-size:11px;font-weight:600;color:var(--blue);cursor:pointer;white-space:nowrap">${c.l}</button>`
  ).join('');

  // Si venimos de un avance guardado, repinta el preview y el botón de envío
  if(hayProgreso){ _smsRenderPreview(); _smsActualizarBotonEnvio(); }
  else { document.getElementById('sms-preview-cont').style.display='none'; }
};

window.smsSetFiltroZona = function(v){ _smsFiltroZona=v; _smsRenderLista(); };

// Aislada de renderSmsPanel para poder repintar solo la lista al cambiar de zona, sin
// re-disparar la restauración de avance ni el resto de chips/estado del panel.
function _smsRenderLista(){
  const listaCompleta = _smsPendientesHoy();
  const lista = _smsFiltroZona ? listaCompleta.filter(c=>(c.zona||'')===_smsFiltroZona) : listaCompleta;
  const cont = document.getElementById('sms-lista-clientes');
  const empty = document.getElementById('sms-empty');

  if(lista.length===0){
    cont.innerHTML='';
    empty.style.display='block';
    empty.textContent = _smsFiltroZona ? 'Ningún cliente pendiente de hoy en esa zona.' : 'No hay clientes pendientes de cobro hoy.';
  } else {
    empty.style.display='none';
    const ORIGEN_LABEL={pendiente:'📋 Hoy', ruta:'🏍️ Ruta', vencido:'⚠️ Vencido'};
    const ORIGEN_COLOR={pendiente:'var(--muted)', ruta:'var(--blue)', vencido:'var(--red)'};
    cont.innerHTML = lista.map(c=>{
      const pendientes=c.numeroPagos-(c.pagosRealizados||0);
      const saldo=window.fmt(Math.max(0,pendientes*c.cuotaSemanal));
      const marcado=_smsSeleccion.has(c._k)?' checked':'';
      return `<label style="display:flex;align-items:center;gap:10px;padding:10px 12px;border:1.5px solid var(--line);border-radius:8px;cursor:pointer" onclick="event.stopPropagation()">
        <input type="checkbox" data-sms-k="${c._k}"${marcado} onchange="window.smsToggleSeleccion('${c._k}',this.checked)" style="width:17px;height:17px;accent-color:#ff5a1f;cursor:pointer;flex-shrink:0">
        <span style="flex:1;min-width:0">
          <span style="display:flex;align-items:center;gap:6px">
            <span style="font-weight:700;font-size:13.5px;color:var(--ink)">${c.nombre}</span>
            <span style="font-size:10.5px;font-weight:700;color:${ORIGEN_COLOR[c._smsOrigen]}">${ORIGEN_LABEL[c._smsOrigen]}</span>
          </span>
          <span style="display:block;font-size:12px;color:var(--muted)">${c.numCliente||''}${c.zona?(' · '+c.zona):''} · ${window.fmt(c.cuotaSemanal)}/sem · Saldo ${saldo}</span>
        </span>
        <button type="button" onclick="event.preventDefault();event.stopPropagation();window.openEditModal('${c._k}')" aria-label="Editar cliente" style="background:none;border:none;color:var(--muted);cursor:pointer;padding:6px 4px;flex-shrink:0;display:flex;align-items:center;justify-content:center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
        </button>
      </label>`;
    }).join('');
  }
}


function _smsRenderChips(){
  const et=document.getElementById('sms-ia-etapa-chips');
  if(et) et.innerHTML = ETAPAS_IA.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_smsEtapa?' active':''}" onclick="window.smsSetEtapa('${t.v}')">${t.l}</button>`
  ).join('');
  const to=document.getElementById('sms-ia-tono-chips');
  if(to) to.innerHTML = TONOS_IA.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_smsTono?' active':''}" onclick="window.smsSetTono('${t.v}')">${t.l}</button>`
  ).join('');
  const ex=document.getElementById('sms-ia-extension-chips');
  if(ex) ex.innerHTML = EXTENSIONES_IA.map(e=>
    `<button type="button" class="ia-tono-chip${e.v===_smsExtension?' active':''}" onclick="window.smsSetExtension('${e.v}')">${e.l}</button>`
  ).join('');
}

window.smsToggleSeleccion = function(k,checked){
  if(checked) _smsSeleccion.add(k); else _smsSeleccion.delete(k);
  _smsGuardarProgreso();
};
window.smsSeleccionarTodos = function(marcar){
  document.querySelectorAll('#sms-lista-clientes input[data-sms-k]').forEach(cb=>{
    cb.checked=marcar;
    const k=cb.getAttribute('data-sms-k');
    if(marcar) _smsSeleccion.add(k); else _smsSeleccion.delete(k);
  });
  _smsGuardarProgreso();
};
window.smsSetEtapa = function(v){ _smsEtapa=v; _smsRenderChips(); _smsGuardarProgreso(); };
window.smsSetTono = function(v){ _smsTono=v; _smsRenderChips(); _smsGuardarProgreso(); };
window.smsSetExtension = function(v){ _smsExtension=v; _smsRenderChips(); _smsGuardarProgreso(); };
window.smsSetFuente = function(v){
  _smsFuente=v;
  document.getElementById('sms-fuente-ia').classList.toggle('active', v==='ia');
  document.getElementById('sms-fuente-plantilla').classList.toggle('active', v==='plantilla');
  document.getElementById('sms-opciones-ia').style.display = v==='ia' ? 'block':'none';
  document.getElementById('sms-opciones-plantilla').style.display = v==='plantilla' ? 'block':'none';
  _smsGuardarProgreso();
};
window.smsInsertarVariable = function(varName){
  const ta=document.getElementById('sms-plantilla-texto');
  const pos=ta.selectionStart||ta.value.length;
  const antes=ta.value.slice(0,pos), despues=ta.value.slice(pos);
  ta.value = antes+'{'+varName+'}'+despues;
  ta.focus();
};

function _smsAplicarPlantilla(texto, c){
  const pendientes=c.numeroPagos-(c.pagosRealizados||0);
  const saldoPend=window.fmt(Math.max(0,pendientes*c.cuotaSemanal));
  return texto
    .replace(/\{nombre\}/g, c.nombre||'')
    .replace(/\{cuota\}/g, window.fmt(c.cuotaSemanal))
    .replace(/\{diaPago\}/g, c.diaPago||'')
    .replace(/\{saldoPend\}/g, saldoPend)
    .replace(/\{pagosHechos\}/g, c.pagosRealizados||0)
    .replace(/\{numeroPagos\}/g, c.numeroPagos||0);
}

async function _smsGenerarUnoIA(c){
  const etapaObj=ETAPAS_IA.find(e=>e.v===_smsEtapa) || ETAPAS_IA[0];
  const tonoObj=TONOS_IA.find(t=>t.v===_smsTono) || TONOS_IA[0];
  const extObj=EXTENSIONES_IA.find(e=>e.v===_smsExtension) || EXTENSIONES_IA[0];
  const extensionInstr=`El mensaje debe tener ${extObj.instr}.`;
  const cuotaNum=Math.round(c.cuotaSemanal||0);
  const pagosHechos=c.pagosRealizados||0;
  // Saldo blindado: 0 para ruta o datos incompletos, nunca NaN (mismo bug que la ficha individual).
  const saldoNum=calcularSaldoConvenioIA(c);
  const nombreGestor=(localStorage.getItem('nombreGestor')||'').trim();
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // Se respeta el montoDefault de la etapa, igual que la ficha individual: las etapas
  // 'seguimiento' y 'ultima' no afirman el impago, así que tampoco deben recibir el monto.
  const incluirMonto = etapaObj.montoDefault;

  const bloqueConsecuencias = obtenerConsecuenciasIA(_smsEtapa);
  const bloqueArgumentos = obtenerArgumentosIA();
  // Mismo criterio que la ficha: con extensión larga, ejemplo largo. El
  // Centro de envío usaba siempre el corto y por eso "detallado" no se
  // notaba tampoco aquí.
  const bloqueFewShot = obtenerEjemploFewShotIA(_smsEtapa, _smsExtension==='detallado');
  const bloqueDatos = construirBloqueDatosIA(c, cuotaNum, saldoNum, '', nombreGestor, incluirMonto);
  const angulo = obtenerSemillaVariabilidadIA(_smsEtapa);

  const systemPrompt = construirSystemPromptSmsIA({etapaObj, tonoObj, extensionInstr, angulo, nombreGestor, firmaTelLinea, bloqueConsecuencias, bloqueArgumentos, bloqueFewShot});

  const userPrompt = bloqueDatos;

  // ── SERVIDOR PRIMERO, TELÉFONO COMO RESPALDO ────────────────────
  // Sexto y último generador por este camino. Aquí importa más que en
  // ningún otro: este panel manda a varios clientes de un jalón, así
  // que una corrección legal que no llegara hasta acá se multiplicaría
  // por cada mensaje de la tanda.
  //
  // El tope de 12 s es POR MENSAJE. En una tanda lenta el respaldo del
  // teléfono entra solo, mensaje por mensaje, sin abortar el resto.
  let data=null, lastErr=null, viaServidor=false;
  try{
    const ctrl=new AbortController();
    const reloj=setTimeout(()=>ctrl.abort(), 12000);
    const resS=await fetch(ARMAR_PROMPT_URL, {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
      body: JSON.stringify({
        tipo:'sms',
        cliente: c,
        opciones:{ etapa:_smsEtapa, tono:_smsTono, extension:_smsExtension,
                   nombreGestor, firmaTel:firmaTelLinea }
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

  const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
  for(const modelo of (data ? [] : MODELOS)){
    try{
      const esGemini3 = modelo.startsWith('gemini-3');
      const genCfg = esGemini3
        ? {maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}}
        : {maxOutputTokens:1200,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingBudget:0}};
      const res=await fetch(
        GEMINI_PROXY_URL,
        {method:'POST', headers:{'Content-Type':'application/json'},
         body:JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{parts:[{text:userPrompt}]}], generationConfig:genCfg})}
      );
      const json=await res.json();
      if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
      data=json; break;
    }catch(e){ lastErr={message:String(e)}; continue; }
  }
  if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
  if(data.error) throw new Error(data.error.message||'Error de la API.');
  // Concatenar TODOS los parts que no sean 'thought' (con gemini-3 el pensamiento puede ocupar parts[0]).
  let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
  texto=texto.replace(/^["'“]|["'”]$/g,'').trim();
  if(!texto) throw new Error('Respuesta vacía.');
  // En lote no hay alert por mensaje: se marca el texto para que el corte sea imposible de pasar por alto.
  if(data.candidates?.[0]?.finishReason==='MAX_TOKENS') texto='⚠️ [CORTADO — revisar antes de enviar] '+texto;
  // Guardrail (ia-guardrail.js). En lote no hay línea de debug por cliente, así
  // que el aviso se antepone al propio texto para que sea imposible no verlo.
  // El guardrail ya no solo avisa: si hay fallo crítico se pide el
  // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
  // segunda tampoco pasa, se entrega igual y marcada — el gestor
  // está en la calle y sin mensaje es peor que con observación.
  const _rev = await revisarYCorregirIA(texto, {contexto:'mensajes', permitirCifras:incluirMonto,
                                     cifrasEsperadas:cifrasAutorizadasIA(saldoNum, cuotaNum, c && c.numCliente)}, (bloqueCorreccion) =>
    segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:systemPrompt, contents:[{parts:[{text:userPrompt}]}],
                     genCfg:{maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}},
                     bloqueCorreccion}));
  texto = _rev.texto;
  const gr = _rev.gr;
  if(!gr.ok) texto='⛔ [REVISAR — '+gr.criticos.map(c=>c.id).join(', ')+'] '+texto;
  // En tanda no hay pantalla donde poner el origen; queda en la consola,
  // que es donde se revisa si un lote salió raro.
  console.log('[ConvAU IA/sms] '+(viaServidor?'servidor':'teléfono')+(_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):'')+' · '+c.numCliente);
  return texto;
}

window.smsGenerarSeleccionados = async function(){
  const btn=document.getElementById('sms-generar-btn');
  const seleccionados=[..._smsSeleccion];
  if(seleccionados.length===0){ alert('Selecciona al menos un cliente.'); return; }

  const plantillaTexto = document.getElementById('sms-plantilla-texto').value.trim();
  if(_smsFuente==='plantilla' && !plantillaTexto){ alert('Escribe una plantilla primero.'); return; }

  btn.disabled=true; const txtOriginal=btn.textContent;
  let ok=0, fallidos=0;

  for(const k of seleccionados){
    const c=window.DB[k]; if(!c) continue;
    btn.textContent=`⏳ Generando ${ok+fallidos+1}/${seleccionados.length}…`;
    try{
      if(_smsFuente==='ia'){
        _smsMensajes[k] = await _smsGenerarUnoIA(c);
      } else {
        _smsMensajes[k] = _smsAplicarPlantilla(plantillaTexto, c);
      }
      _smsEstado[k]='pendiente';
      ok++;
    }catch(e){
      console.error('Error generando SMS para', c.nombre, e);
      _smsMensajes[k] = '';
      _smsEstado[k]='error';
      fallidos++;
    }
  }

  btn.disabled=false; btn.textContent=txtOriginal;

  // Orden de envío = el mismo orden en que aparecen en el listado de hoy, solo los que
  // sí tienen mensaje. Se conserva quién ya iba enviado (por si se regenera a media jornada).
  const ordenListado = _smsPendientesHoy().map(c=>c._k);
  _smsOrden = ordenListado.filter(k=>_smsSeleccion.has(k) && _smsMensajes[k]);
  _smsAbiertoK = null;
  _smsGuardarProgreso();

  _smsRenderPreview();
  _smsActualizarBotonEnvio();
  if(fallidos>0) alert(`Se generaron ${ok} mensajes. ${fallidos} fallaron (revisa el listado, puedes escribirlos a mano).`);
};

function _smsRenderPreview(){
  const seleccionados=[..._smsSeleccion];
  const cont=document.getElementById('sms-preview-lista');
  const wrap=document.getElementById('sms-preview-cont');
  wrap.style.display = seleccionados.length ? 'block' : 'none';

  cont.innerHTML = seleccionados.map(k=>{
    const c=window.DB[k]; if(!c) return '';
    const texto=_smsMensajes[k]||'';
    const estado=_smsEstado[k]||'pendiente';
    const enviado=_smsEnviados.has(k);
    const esActual = _smsAbiertoK===k && !enviado;
    const badgeColor = enviado ? 'var(--green)' : estado==='error' ? 'var(--red)' : 'var(--muted)';
    const badgeTxt = enviado ? '✅ Enviado' : estado==='error' ? '❌ Error' : '⏳ Pendiente';
    const borde = enviado ? 'var(--green)' : esActual ? 'var(--blue)' : 'var(--line)';
    return `<div style="border:1.5px solid ${borde};border-radius:8px;padding:10px 12px;${enviado?'opacity:.55;':''}" id="sms-card-${k}">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;gap:8px">
        <label style="display:flex;align-items:center;gap:8px;flex:1;min-width:0;cursor:pointer">
          <input type="checkbox"${enviado?' checked':''} onchange="window.smsToggleEnviado('${k}',this.checked)" style="width:16px;height:16px;accent-color:#25d366;cursor:pointer;flex-shrink:0">
          <span style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${c.nombre} <span style="font-weight:400;color:var(--muted);font-size:12px">(${c.telefono||'sin tel'})</span></span>
        </label>
        <span style="font-size:11.5px;font-weight:700;color:${badgeColor};flex-shrink:0" id="sms-badge-${k}">${badgeTxt}</span>
      </div>
      <textarea rows="3" style="width:100%;padding:8px 10px;border-radius:6px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font-size:12.5px;font-family:'Inter',sans-serif;outline:none;resize:vertical;box-sizing:border-box"
        onchange="window.smsEditarTexto('${k}',this.value)">${texto}</textarea>
    </div>`;
  }).join('');
}
window.smsEditarTexto = function(k, val){ _smsMensajes[k]=val; _smsGuardarProgreso(); };

// Marcar/desmarcar enviado a mano, por si en campo el orden no aplica.
window.smsToggleEnviado = function(k, checked){
  if(checked) _smsEnviados.add(k); else _smsEnviados.delete(k);
  if(_smsAbiertoK===k && checked) _smsAbiertoK=null;
  _smsGuardarProgreso();
  _smsRenderPreview();
  _smsActualizarBotonEnvio();
};

// El "siguiente" NO se guarda como índice: se deriva siempre del primer no-enviado de
// _smsOrden. Así, si el gestor marca o desmarca a alguien a mano, el flujo se reacomoda solo.
function _smsProximo(excluir){
  return _smsOrden.find(k => k!==excluir && !_smsEnviados.has(k)) || null;
}

function _smsActualizarBotonEnvio(){
  const btn=document.getElementById('sms-enviar-btn');
  const cont=document.getElementById('sms-envio-contador');
  if(!btn) return;
  const total=_smsOrden.length;
  const hechos=_smsOrden.filter(k=>_smsEnviados.has(k)).length;
  if(cont) cont.textContent = total ? `Enviados: ${hechos} / ${total}` : '';
  if(!total){ btn.style.display='none'; return; }
  btn.style.display='';
  btn.disabled=false;

  // Si ya abrimos WhatsApp para alguien y sigue sin marcarse, el próximo tap lo marca y avanza.
  if(_smsAbiertoK && !_smsEnviados.has(_smsAbiertoK)){
    const sig=_smsProximo(_smsAbiertoK);
    btn.textContent = sig
      ? `➡️ Siguiente: ${window.DB[sig]?.nombre||''}`
      : `✅ Marcar enviado a ${window.DB[_smsAbiertoK]?.nombre||''}`;
    return;
  }
  const prox=_smsProximo(null);
  if(prox){ btn.textContent = `📲 Enviar a ${window.DB[prox]?.nombre||''}`; }
  else { btn.textContent='✅ Todos enviados'; btn.disabled=true; }
}

window.smsEnviarSiguiente = function(){
  const resumen=document.getElementById('sms-envio-resumen');
  // Primer efecto del tap: cerrar el anterior que ya se había abierto.
  if(_smsAbiertoK && !_smsEnviados.has(_smsAbiertoK)){
    _smsEnviados.add(_smsAbiertoK);
    _smsAbiertoK=null;
  }
  const k=_smsProximo(null);
  if(!k){
    _smsGuardarProgreso(); _smsRenderPreview(); _smsActualizarBotonEnvio();
    if(resumen){ resumen.style.color='var(--green)'; resumen.textContent='✅ Terminaste todos los envíos de hoy.'; }
    return;
  }
  const c=window.DB[k];
  const tel=(c?.telefono||'').replace(/\D/g,'');
  if(!tel){
    // Sin teléfono no hay a dónde abrir: se marca para no trabar la fila y se avisa.
    _smsEnviados.add(k);
    _smsGuardarProgreso(); _smsRenderPreview(); _smsActualizarBotonEnvio();
    if(resumen){ resumen.style.color='var(--red)'; resumen.textContent=`⚠️ ${c?.nombre||'Cliente'} no tiene teléfono: se saltó.`; }
    return;
  }
  const url=`https://wa.me/52${tel}?text=${encodeURIComponent(_smsMensajes[k]||'')}`;
  _smsAbiertoK=k;
  _smsGuardarProgreso();
  _smsRenderPreview();
  _smsActualizarBotonEnvio();
  if(resumen){ resumen.style.color='var(--muted)'; resumen.textContent=`Se abrió WhatsApp de ${c.nombre}. Cuando vuelvas, toca el botón para marcarlo y seguir.`; }
  window.open(url,'_blank');
};

window.smsReiniciarEnvio = function(){
  if(!confirm('¿Reiniciar el avance de envío de hoy? Los mensajes generados se conservan; solo se desmarcan los enviados.')) return;
  _smsEnviados=new Set();
  _smsAbiertoK=null;
  _smsGuardarProgreso();
  _smsRenderPreview();
  _smsActualizarBotonEnvio();
  const resumen=document.getElementById('sms-envio-resumen');
  if(resumen){ resumen.style.color='var(--muted)'; resumen.textContent='Avance reiniciado.'; }
};

window.smsExportarCSV = async function(){
  const seleccionados=[..._smsSeleccion].filter(k=>_smsMensajes[k]);
  if(seleccionados.length===0){ alert('No hay mensajes generados para exportar.'); return; }

  const resumen=document.getElementById('sms-envio-resumen');

  if(typeof XLSX === 'undefined'){
    resumen.style.color='var(--red)';
    resumen.textContent = '❌ No se pudo cargar la librería de Excel (requiere conexión a internet la primera vez). Intenta de nuevo con datos/wifi activo.';
    return;
  }

  const filas = [['#','Cliente','Link WhatsApp']];
  let i = 0;
  seleccionados.forEach(k=>{
    const c=window.DB[k]; if(!c) return;
    i++;
    const telLimpio = (c.telefono||'').replace(/\D/g,'');
    const link = `https://wa.me/52${telLimpio}?text=${encodeURIComponent(_smsMensajes[k])}`;
    filas.push([i, c.nombre||'', link]);
  });

  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws['!cols'] = [{wch:5}, {wch:26}, {wch:70}];
  // Convertir la columna de links en hipervínculos reales clicables (no solo texto plano).
  for(let r=1; r<filas.length; r++){
    const addr = 'C' + (r+1);
    if(ws[addr]){
      ws[addr].l = { Target: ws[addr].v };
    }
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Links WhatsApp');

  const fechaStr = new Date().toISOString().slice(0,10);
  const nombreArchivo = `whatsapp-links-conv-au-${fechaStr}.xlsx`;

  try{
    if(window.guardarYCompartirArchivo){
      // Dentro del APK: XLSX.writeFile() dispara una descarga estilo navegador
      // que en un WebView nativo no hace nada visible. Aquí se genera el
      // archivo real en base64 y se guarda+comparte con el menú nativo de
      // Android (Guardar en Descargas, WhatsApp, Drive, etc.).
      const base64 = XLSX.write(wb, {bookType:'xlsx', type:'base64'});
      await window.guardarYCompartirArchivo(nombreArchivo, base64);
    } else {
      XLSX.writeFile(wb, nombreArchivo);
    }
    resumen.style.color='var(--green)';
    resumen.textContent = `✅ Excel exportado con ${filas.length-1} link(s) de WhatsApp.`;
  }catch(e){
    resumen.style.color='var(--red)';
    resumen.textContent = '❌ No se pudo exportar el archivo.';
  }
};

// ═══════════════════════════════════════════════════════════════
// CENTRO DE ENVÍO NATIVO — última pantalla que seguía siendo HTML
// ═══════════════════════════════════════════════════════════════
//
// POR QUÉ ES UN PANEL Y NO UNA ACTIVITY PROPIA: la pantalla de Ajustes
// ya tiene una Activity genérica dirigida por esquema (AjustesPanelSheet
// + AjustesCampos.kt) con seis paneles funcionando en campo. Escribir
// una Activity aparte para esta sola pantalla significaba manifest
// nuevo, plugin nuevo, layouts nuevos y otro paso en el workflow — todo
// Kotlin que no se puede verificar antes de compilar. Aquí solo hicieron
// falta tres tipos de campo nuevos (opciones, casillas, mensajes) que
// además quedan disponibles para cualquier panel futuro.
//
// NADA DE LA LÓGICA CAMBIA. _smsPendientesHoy(), _smsGenerarUnoIA(),
// _smsAplicarPlantilla(), el orden de envío y la persistencia del avance
// son exactamente los mismos que usa la versión HTML — este bloque solo
// los viste de esquema y traduce los toques de vuelta. Es la misma regla
// de siempre: JS calcula, Kotlin presenta.
//
// La versión HTML de arriba NO se borra: fuera del APK (navegador) sigue
// siendo la única que hay, y la regla del proyecto es no quitar el HTML
// de una pantalla hasta que su versión nativa aguante una semana de campo.

const _SMS_ORIGEN_ETIQUETA = {pendiente:'Hoy', ruta:'Ruta', vencido:'Vencido'};

// La plantilla en modo nativo no puede leerse de un <textarea>: vive
// aquí y viaja en valoresJson como cualquier otro campo del esquema.
let _smsPlantillaNat = '';

function _smsPlug(){
  return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AjustesSheetPlugin;
}

/** Los que se ven ahora mismo, ya con el filtro de zona aplicado. */
function _smsVisibles(){
  const todos = _smsPendientesHoy();
  return _smsFiltroZona ? todos.filter(c=>(c.zona||'')===_smsFiltroZona) : todos;
}

/** Orden de envío canónico: el mismo del listado de hoy, no el de selección. */
function _smsOrdenListado(){ return _smsPendientesHoy().map(c=>c._k); }

/** Los que aparecen en la vista previa: generados y también los que
 *  fallaron, para que el gestor pueda escribirlos a mano en vez de
 *  perderlos. */
function _smsClavesPrevia(){
  return _smsOrdenListado().filter(k=>_smsSeleccion.has(k) && (_smsMensajes[k] || _smsEstado[k]));
}

// ── Lo capturado en pantalla, de vuelta al estado ────────────────
// Cada evento de la Activity trae valoresJson con TODO lo que hay en
// pantalla en ese momento. Ingerirlo antes de actuar es lo que permite
// que el panel se repinte completo sin perder una corrección que el
// gestor acabara de escribir a mano en una tarjeta.
function _smsIngerir(v){
  if(!v || typeof v!=='object') return;

  // El orden importa: las casillas que llegan corresponden a la lista
  // que estaba pintada con el filtro ANTERIOR. Si se aplicara primero
  // la zona nueva, se borrarían las selecciones de la zona anterior.
  if(Array.isArray(v.clientes)){
    for(const c of _smsVisibles()) _smsSeleccion.delete(c._k);
    for(const k of v.clientes) _smsSeleccion.add(k);
  }
  if(typeof v.zona === 'string')      _smsFiltroZona = v.zona;
  if(typeof v.fuente === 'string' && v.fuente)       _smsFuente = v.fuente;
  if(typeof v.etapa === 'string' && v.etapa)         _smsEtapa = v.etapa;
  if(typeof v.tono === 'string' && v.tono)           _smsTono = v.tono;
  if(typeof v.extension === 'string' && v.extension) _smsExtension = v.extension;
  if(typeof v.plantilla === 'string') _smsPlantillaNat = v.plantilla;

  if(v.previa && typeof v.previa === 'object' && !Array.isArray(v.previa)){
    for(const k of Object.keys(v.previa)) _smsMensajes[k] = String(v.previa[k] || '');
  }
  if(Array.isArray(v.previaEnviados)) _smsEnviados = new Set(v.previaEnviados);

  _smsGuardarProgreso();
}

// ── Etiqueta del botón de envío ──────────────────────────────────
// Misma lógica que _smsActualizarBotonEnvio() del HTML, sin tocar DOM:
// si ya se abrió WhatsApp de alguien y sigue sin marcarse, el próximo
// toque lo marca y avanza.
function _smsBotonEnvio(){
  const total = _smsOrden.length;
  if(!total) return null;
  const hechos = _smsOrden.filter(k=>_smsEnviados.has(k)).length;
  if(_smsAbiertoK && !_smsEnviados.has(_smsAbiertoK)){
    const sig = _smsProximo(_smsAbiertoK);
    return sig
      ? {texto:`Siguiente: ${(window.DB[sig]||{}).nombre||''}`, activo:true, hechos, total}
      : {texto:`Marcar enviado a ${(window.DB[_smsAbiertoK]||{}).nombre||''}`, activo:true, hechos, total};
  }
  const prox = _smsProximo(null);
  if(prox) return {texto:`Enviar a ${(window.DB[prox]||{}).nombre||''}`, activo:true, hechos, total};
  return {texto:'Todos enviados', activo:false, hechos, total};
}

// ── El esquema ───────────────────────────────────────────────────
window._smsCamposNativos = function(){
  const todos = _smsPendientesHoy();
  const lista = _smsVisibles();
  const zonas = [...new Set(todos.map(c=>c.zona||'').filter(Boolean))].sort();
  const campos = [];

  campos.push({tipo:'nota', texto:'Genera los mensajes de los pendientes de hoy y mándalos uno por uno. El avance se guarda solo y se reinicia mañana.'});

  // El filtro de zona solo estorba cuando no hay de dónde escoger.
  if(zonas.length > 1){
    campos.push({tipo:'opciones', clave:'zona', etiqueta:'Zona', accion:'smsZona',
      valor:_smsFiltroZona,
      opciones:[{v:'', l:'Todas'}].concat(zonas.map(z=>({v:z, l:z})))});
  }

  campos.push({tipo:'casillas', clave:'clientes', etiqueta:'Pendientes de hoy',
    vacio: _smsFiltroZona
      ? 'Ningún pendiente de hoy en esa zona.'
      : 'No hay clientes pendientes de cobro hoy.',
    items: lista.map(c=>{
      const restantes = (c.numeroPagos||0) - (c.pagosRealizados||0);
      const saldo = window.fmt(Math.max(0, restantes*(c.cuotaSemanal||0)));
      const partes = [_SMS_ORIGEN_ETIQUETA[c._smsOrigen] || ''];
      if(c.zona) partes.push(c.zona);
      partes.push(window.fmt(c.cuotaSemanal) + '/sem');
      partes.push('Saldo ' + saldo);
      return {v:c._k, l:c.nombre||'(sin nombre)', sub:partes.filter(Boolean).join(' · '),
              marcado:_smsSeleccion.has(c._k)};
    })});

  if(lista.length){
    campos.push({tipo:'opciones', clave:'fuente', etiqueta:'Cómo se escribe', accion:'smsFuente',
      valor:_smsFuente,
      opciones:[{v:'ia', l:'Generar con IA'}, {v:'plantilla', l:'Usar plantilla'}]});

    if(_smsFuente === 'ia'){
      campos.push({tipo:'opciones', clave:'etapa', etiqueta:'Etapa', valor:_smsEtapa,
        opciones:ETAPAS_IA.map(t=>({v:t.v, l:t.l}))});
      campos.push({tipo:'opciones', clave:'tono', etiqueta:'Tono', valor:_smsTono,
        opciones:TONOS_IA.map(t=>({v:t.v, l:t.l}))});
      campos.push({tipo:'opciones', clave:'extension', etiqueta:'Extensión', valor:_smsExtension,
        opciones:EXTENSIONES_IA.map(e=>({v:e.v, l:e.l}))});
    } else {
      campos.push({tipo:'texto', clave:'plantilla', etiqueta:'Plantilla', lineas:4,
        valor:_smsPlantillaNat,
        pista:'Hola {nombre}, tienes un pago pendiente de {cuota}…',
        variables:(window.VAR_CHIPS||[]).map(c=>({v:c.v, l:c.l}))});
    }

    campos.push({tipo:'boton', clave:'smsGenerar',
      texto:'Generar mensajes de los seleccionados', estilo:'primario'});
  }

  // ── Vista previa ──
  const claves = _smsClavesPrevia();
  if(claves.length){
    const b = _smsBotonEnvio();
    campos.push({tipo:'mensajes', clave:'previa',
      etiqueta:'Mensajes listos',
      ayuda: b ? `Enviados ${b.hechos} de ${b.total}. Puedes corregir cualquier texto antes de mandarlo.`
                : 'Puedes corregir cualquier texto antes de mandarlo.',
      accionMarcar:'smsMarcar',
      items: claves.map(k=>{
        const c = window.DB[k] || {};
        const enviado = _smsEnviados.has(k);
        const error = _smsEstado[k] === 'error';
        const actual = _smsAbiertoK === k && !enviado;
        return {
          v:k,
          l:c.nombre || '(sin nombre)',
          sub:c.telefono || 'sin teléfono',
          texto:_smsMensajes[k] || '',
          estado: enviado ? 'enviado' : error ? 'error' : actual ? 'actual' : 'pendiente',
          insignia: enviado ? 'Enviado'
                  : error ? 'Falló — escríbelo tú'
                  : actual ? 'WhatsApp abierto'
                  : 'Pendiente'
        };
      })});

    if(b){
      campos.push({tipo:'boton', clave:'smsEnviar', texto:b.texto,
        estilo: b.activo ? 'primario' : 'secundario'});
      campos.push({tipo:'boton', clave:'smsReiniciar', texto:'Reiniciar avance de hoy',
        estilo:'secundario',
        confirmar:'¿Reiniciar el avance de envío de hoy?\n\nLos mensajes generados se conservan; solo se desmarcan los que ya enviaste.'});
    }
  }

  return campos;
};

/** Estado inicial al abrir el panel: mismo arranque que renderSmsPanel,
 *  sin la parte que pinta el HTML. */
window._smsPrepararNativo = function(){
  const hayProgreso = _smsCargarProgreso();
  if(!hayProgreso){
    _smsSeleccion = new Set();
    _smsMensajes = {};
    _smsEstado = {};
    _smsEnviados = new Set();
    _smsOrden = [];
    _smsAbiertoK = null;
  }
  _smsFiltroZona = '';   // igual que en HTML: abre siempre en "todas"
};

// ── Acciones ─────────────────────────────────────────────────────
window._smsAccionNativa = function(clave, valor, v){
  _smsIngerir(v);

  switch(clave){
    // Cambiar zona u origen redibuja: de eso dependen la lista y qué
    // controles tienen sentido debajo.
    case 'smsZona':
    case 'smsFuente':
      window._ajRepintarPanel('', '');
      return;

    case 'smsGenerar':   _smsGenerarNativo(); return;
    case 'smsEnviar':    _smsEnviarNativo();  return;

    case 'smsMarcar':
      // OJO: aquí NO se invierte nada. La casilla ya cambió sola en
      // pantalla al tocarla, y su estado nuevo viajó dentro de
      // previaEnviados, que _smsIngerir acaba de aplicar. Invertirlo
      // otra vez dejaría la marca justo al revés de lo que se ve.
      if(_smsAbiertoK === valor && _smsEnviados.has(valor)) _smsAbiertoK = null;
      _smsGuardarProgreso();
      window._ajRepintarPanel('', '');
      return;

    case 'smsReiniciar':
      _smsEnviados = new Set();
      _smsAbiertoK = null;
      _smsGuardarProgreso();
      window._ajRepintarPanel('Avance reiniciado. Los mensajes generados siguen ahí.', 'aviso');
      return;
  }
};

async function _smsGenerarNativo(){
  const seleccionados = _smsOrdenListado().filter(k=>_smsSeleccion.has(k));
  if(!seleccionados.length){
    window._ajRepintarPanel('Selecciona al menos un cliente.', 'error');
    return;
  }
  const plantilla = (_smsPlantillaNat || '').trim();
  if(_smsFuente === 'plantilla' && !plantilla){
    window._ajRepintarPanel('Escribe una plantilla primero.', 'error');
    return;
  }

  let ok = 0, fallidos = 0;
  for(const k of seleccionados){
    const c = window.DB[k];
    if(!c) continue;
    // Avance sin repintar: si se repintara el panel entero en cada
    // vuelta, se destruirían y recrearían todas las cajas de texto y el
    // gestor perdería el lugar de la lista. Ver EXTRA_SOLO_MENSAJE.
    window._ajAvisoRapido(`Generando ${ok + fallidos + 1} de ${seleccionados.length}…`, 'aviso');
    try{
      _smsMensajes[k] = (_smsFuente === 'ia')
        ? await _smsGenerarUnoIA(c)
        : _smsAplicarPlantilla(plantilla, c);
      _smsEstado[k] = 'pendiente';
      ok++;
    }catch(e){
      console.error('[ConvAU envío] no se pudo generar para', c.nombre, e);
      _smsMensajes[k] = '';
      _smsEstado[k] = 'error';
      fallidos++;
    }
  }

  // Orden de envío = el del listado de hoy, solo los que sí tienen
  // mensaje. Se conserva quién ya iba enviado por si se regenera a
  // media jornada.
  _smsOrden = _smsOrdenListado().filter(k=>_smsSeleccion.has(k) && _smsMensajes[k]);
  _smsAbiertoK = null;
  _smsGuardarProgreso();

  window._ajRepintarPanel(
    fallidos
      ? `${ok} mensajes listos. ${fallidos} fallaron: escríbelos a mano en su tarjeta.`
      : `${ok} mensajes listos. Revísalos y toca Enviar.`,
    fallidos ? 'aviso' : 'ok'
  );
}

function _smsEnviarNativo(){
  // Primer efecto del toque: cerrar al anterior que ya se había abierto.
  if(_smsAbiertoK && !_smsEnviados.has(_smsAbiertoK)){
    _smsEnviados.add(_smsAbiertoK);
    _smsAbiertoK = null;
  }
  const k = _smsProximo(null);
  if(!k){
    _smsGuardarProgreso();
    window._ajRepintarPanel('Terminaste todos los envíos de hoy.', 'ok');
    return;
  }
  const c = window.DB[k] || {};
  const tel = String(c.telefono || '').replace(/\D/g, '');
  if(!tel){
    // Sin teléfono no hay a dónde abrir: se marca para no trabar la
    // fila y se avisa, igual que en la versión HTML.
    _smsEnviados.add(k);
    _smsGuardarProgreso();
    window._ajRepintarPanel(`${c.nombre || 'Ese cliente'} no tiene teléfono: se saltó.`, 'error');
    return;
  }

  // window.open() no sirve aquí: el WebView está DEBAJO de la Activity
  // del panel, así que abriría una página que nadie ve. El Intent sale
  // del lado nativo, desde la pantalla que de verdad está arriba.
  const AJ = _smsPlug();
  if(!AJ || !AJ.abrirWhatsapp){
    // ANTES caía a window.open(), que en modo nativo abre una pestaña
    // DENTRO del WebView: invisible, y encima queda ahí. Es el mismo
    // fallo que dejaba fichas de cliente abiertas al fondo.
    //
    // Sin el puente nativo no hay forma de abrir WhatsApp desde aquí, y
    // fingir que sí lo hay es peor: el gestor marcaría como enviado algo
    // que nunca salió.
    window._ajRepintarPanel(
      'No se pudo abrir WhatsApp desde esta pantalla. Cierra el panel y vuelve a entrar.', 'error');
    return;
  }

  // El cliente se marca como "abierto" DESPUÉS de que el Intent salga.
  //
  // Antes se marcaba y se avisaba "Se abrió WhatsApp de Fulano" ANTES de
  // saber si había salido, y el fallo solo iba a la consola. Si el
  // Intent fallaba, el gestor leía que se abrió, tocaba para pasar al
  // siguiente, y ese cliente quedaba marcado como enviado sin haber
  // recibido nada. En una cobranza eso no se puede permitir.
  AJ.abrirWhatsapp({telefono:'52' + tel, texto:_smsMensajes[k] || ''})
    .then(()=>{
      _smsAbiertoK = k;
      _smsGuardarProgreso();
      window._ajRepintarPanel(
        `Se abrió WhatsApp de ${c.nombre || ''}. Al volver, toca el botón para marcarlo y seguir.`, ''
      );
    })
    .catch(e=>{
      console.error('[ConvAU envío] no se pudo abrir WhatsApp', e);
      // NO se marca nada: el cliente sigue pendiente para el próximo toque.
      _smsAbiertoK = null;
      window._ajRepintarPanel(
        `No se pudo abrir WhatsApp de ${c.nombre || 'ese cliente'}: ` +
        ((e && (e.message || e.errorMessage)) || 'error') +
        '. Sigue pendiente.', 'error');
    });
}
