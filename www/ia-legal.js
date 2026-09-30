// ═══════════════════════════════════════════════════════════════
// ia-legal.js — Asistente de respuesta legal (panel "Ajustes")
// window.generarRespuestaLegal — herramienta de apoyo, no ligada a un cliente del listado.
// Responde a debtores combativos/argumentativos: refutación firme antes de mostrar
// canales formales. CONTEXTO_LEGAL_CREDITO usa condiciones APLICA-CUANDO por cláusula.
// Dos límites regulatorios no negociables: prohibición de contacto a terceros y
// prohibición de contacto fuera de horario — nunca deben removerse de este prompt.
// ES module.
// ═══════════════════════════════════════════════════════════════

import { TONOS_IA, EXTENSIONES_IA, GEMINI_PROXY_URL, ARMAR_PROMPT_URL, fetchConTope,
         pedirFinalIA, finalDelServidorIA, revisionDelServidorIA, etiquetaRevisionIA,
         jsonDeRespuestaIA } from './ia-mensajes.js';
import { MODELOS_REDACCION, configGeneracionIA, leerRespuestaIA, pedirConEsperaIA } from './ia-nucleo.js';
import { validarSalidaIA, revisarYCorregirIA } from './ia-guardrail.js';
import { segundaVueltaIA } from './ia-shared.js';
import { campoTexto, campoNum } from './ia-campos.js';
// El contexto legal y el armado del prompt viven en ia-nucleo-legal.js:
// es puro y el servidor lo importa igual que el teléfono.
import { construirPromptLegal } from './ia-nucleo-legal.js';


let _iaRespTono = 'formal';
function renderRespTonoChips(){
  const cont=document.getElementById('resp-tono-chips');
  if(!cont) return;
  cont.innerHTML = TONOS_IA.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_iaRespTono?' active':''}" onclick="window.setRespTonoIA('${t.v}')">${t.l}</button>`
  ).join('');
}
window.setRespTonoIA = function(v){ _iaRespTono=v; renderRespTonoChips(); };
renderRespTonoChips();

let _iaRespExtension = 'normal';
function renderRespExtensionChips(){
  const cont=document.getElementById('resp-extension-chips');
  if(!cont) return;
  cont.innerHTML = EXTENSIONES_IA.map(e=>
    `<button type="button" class="ia-tono-chip${e.v===_iaRespExtension?' active':''}" onclick="window.setRespExtensionIA('${e.v}')">${e.l}</button>`
  ).join('');
}
window.setRespExtensionIA = function(v){
  _iaRespExtension=v;
  const li=document.getElementById('resp-lineas-custom'); if(li) li.value='';
  renderRespExtensionChips();
};
renderRespExtensionChips();

window.generarRespuestaLegal = async function(){
  const input=document.getElementById('resp-input');
  const mensajeCliente=campoTexto('resp-input').trim();
  if(!mensajeCliente){ window._iaAvisar('Pega primero el mensaje del cliente.'); return; }
  const btn=document.getElementById('resp-generar-btn');
  const tonoObj=TONOS_IA.find(t=>t.v===_iaRespTono) || TONOS_IA[0];
  const lineasCustom=campoNum('resp-lineas-custom');
  let extensionInstr;
  if(lineasCustom && lineasCustom>0){
    extensionInstr=`El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom===1?'':'s'} (ni más ni menos).`;
  } else {
    const extObj=EXTENSIONES_IA.find(e=>e.v===_iaRespExtension);
    extensionInstr=`El mensaje debe tener ${extObj ? extObj.instr : '4 a 6 líneas'}.`;
  }
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  const prompt = construirPromptLegal({ mensajeCliente, tonoInstr: tonoObj.instr, extensionInstr, firmaTelLinea });

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    // ── SERVIDOR PRIMERO, TELÉFONO COMO RESPALDO ──────────────────
    // De los cinco generadores este es el que más gana con el cambio:
    // el contexto legal del contrato y de la normativa se corrige con
    // un despliegue de Netlify, no con un APK que todos los gestores
    // tienen que instalar. Si el servidor no contesta, el prompt de
    // aquí arriba —el mismo, del mismo archivo— sigue funcionando.
    let data=null, lastErr=null, viaServidor=false;
    let _srvFinal=null;            // v417: el texto ya revisado por el servidor
    try{
      const ctrl=new AbortController();
      const reloj=setTimeout(()=>ctrl.abort(), 12000);
      const resS=await fetchConTope(ARMAR_PROMPT_URL, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
        body: JSON.stringify({
          tipo:'legal',
          cliente:{},
          opciones:{ mensajeCliente, tonoInstr:tonoObj.instr, extensionInstr, firmaTelLinea },
          ...pedirFinalIA()
        })
      }, 30000);
      clearTimeout(reloj);
      const js=await jsonDeRespuestaIA(resS, 'armar-prompt');   // v421: res.ok primero
      if(js && js.gemini && !js.gemini.error){
        data=js.gemini; viaServidor=true;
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
        // El perfil 'legal' es el único que piensa (MEDIUM) y baja la
        // temperatura: aquí se razona sobre normativa, no se busca la frase
        // que suene mejor. Estaba escrito solo aquí, así que el servidor
        // —el camino normal— generaba con el perfil de redacción.
        const genCfg = configGeneracionIA('legal', modelo);
        // Una cuota llena no es un fallo definitivo: es un fallo con hora.
        // El 429 no lo provoca el contenido sino el reloj, asi que el
        // reintento repite la MISMA peticion. Ver pedirConEsperaIA en
        // ia-nucleo.js: antes, el `continue` de abajo avanzaba al
        // siguiente modelo de una lista de UNO y se rendia al instante.
        const _cuerpoIA=JSON.stringify({modelo, contents:[{parts:[{text:prompt}]}], generationConfig:genCfg});
        const json=await pedirConEsperaIA(async ()=>{
          const res=await fetchConTope(
            GEMINI_PROXY_URL,
            {method:'POST', headers:{'Content-Type':'application/json'}, body:_cuerpoIA},
            30000
          );
          return await jsonDeRespuestaIA(res, 'gemini-proxy');   // v421: res.ok primero
        }, {avisar:(ms,i)=>{ window._iaAvisar && window._iaAvisar('Cuota del modelo llena · reintento '+i+' en '+(ms/1000)+' s'); }});
        if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    // Concatenar TODOS los parts que no sean 'thought' (con gemini-3 el pensamiento puede ocupar parts[0]).
    // El orden importa, y estaba al reves: el throw por texto vacio iba
    // ANTES de mirar finishReason, asi que el aviso de corte por tokens
    // no se ejecutaba NUNCA en el caso grave (sin texto) y solo salia en
    // el leve (texto a medias). leerRespuestaIA mira primero POR QUE no
    // hay texto. Y un bloqueo del filtro, que antes llegaba como
    // "Respuesta vacia, intenta de nuevo", ahora se llama por su nombre.
    const _r=leerRespuestaIA(data);
    let texto=_srvFinal ? _srvFinal.textoPrimero : _r.texto;
    if(!texto) throw new Error(_r.motivo);
    if(_srvFinal ? _srvFinal.cortado : _r.cortado){
      window._iaAvisar('⚠️ La respuesta se cortó por límite de tokens. Revísala y complétala antes de usarla, o genera de nuevo.');
    }

    // Guardrail (ia-guardrail.js) — modo reporte. Aquí sí se permiten cifras:
    // es una réplica y puede tener que retomar las que el cliente mencionó.
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    // v417: la revisión del servidor, si llegó completa; si no, la de aquí.
    const _rev = _srvFinal ? revisionDelServidorIA(_srvFinal) : await revisarYCorregirIA(texto, {contexto:'legal', permitirCifras:true}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:'', contents:[{parts:[{text:prompt+bloqueCorreccion}]}],
                       genCfg:configGeneracionIA('legal', MODELOS_REDACCION[0]),
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    document.getElementById('resp-preview').value=texto;
    document.getElementById('resp-resultado').style.display='block';
    const copiarMsg=document.getElementById('resp-copiar-msg');
    // El origen se anota aquí porque este panel no tiene línea de
    // diagnóstico propia: es el único dato que confirma si la respuesta
    // vino del servidor o del respaldo del teléfono.
    if(copiarMsg){ copiarMsg.style.color=gr.ok?'var(--muted)':'var(--red)'; copiarMsg.textContent=(gr.ok?'':gr.resumen+' · ')+(viaServidor?'servidor':'teléfono')+etiquetaRevisionIA(!!_srvFinal)+(_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):''); }
  }catch(e){
    console.error(e);
    window._iaAvisar('❌ No se pudo generar la respuesta: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.copiarRespuestaLegal = function(){
  const ta=document.getElementById('resp-preview');
  const msg=document.getElementById('resp-copiar-msg');
  const texto=(ta.value||'').trim();
  if(!texto) return;
  const marcarOk=()=>{ if(msg){ msg.textContent='✅ Copiado al portapapeles.'; setTimeout(()=>{ if(msg) msg.textContent=''; },2500); } };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(texto).then(marcarOk).catch(()=>{
      ta.select(); document.execCommand('copy'); marcarOk();
    });
  } else {
    ta.select(); document.execCommand('copy'); marcarOk();
  }
};

// ── MENSAJES DIRECTOS (Ajustes) — mensaje libre por WhatsApp, sin ligar a un cliente ni mencionar cantidades ──
