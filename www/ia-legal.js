// ═══════════════════════════════════════════════════════════════
// ia-legal.js — Asistente de respuesta legal (panel "Ajustes")
// window.generarRespuestaLegal — herramienta de apoyo, no ligada a un cliente del listado.
// Responde a debtores combativos/argumentativos: refutación firme antes de mostrar
// canales formales. CONTEXTO_LEGAL_CREDITO usa condiciones APLICA-CUANDO por cláusula.
// Dos límites regulatorios no negociables: prohibición de contacto a terceros y
// prohibición de contacto fuera de horario — nunca deben removerse de este prompt.
// ES module.
// ═══════════════════════════════════════════════════════════════

import { TONOS_IA, EXTENSIONES_IA, GEMINI_KEY_WA } from './ia-mensajes.js';
import { validarSalidaIA } from './ia-guardrail.js';

// ── ASISTENTE DE RESPUESTA LEGAL (Ajustes) — herramienta de apoyo, no ligada a un cliente del listado ──
const CONTEXTO_LEGAL_CREDITO = `Estos son los hechos reales y verificados del contrato de crédito con Banco Azteca y su Pagaré, más las reglas de conducta de cobranza del negocio y la normativa pública aplicable. Cada punto indica entre paréntesis CUÁNDO APLICA. Usa SOLO los puntos cuya condición coincida con algo que el cliente realmente planteó en su mensaje — ignora por completo los demás, aunque estén disponibles aquí. Nunca inventes cifras, plazos ni cláusulas adicionales que no estén en esta lista.

Nota de procedencia (interna, no la repitas al cliente): los puntos marcados "(pendiente verificar)" vienen del contrato/pagaré y Angel aún no los ha confirmado contra el documento firmado real — por eso no llevan número de cláusula. Los puntos marcados "Ley/Disposición pública" están verificados contra fuente oficial (DOF/CONDUSEF/LGTOC) y no dependen de esa revisión.

- Contacto con terceros / hostigamiento (APLICA CUANDO: el cliente se queja de que se contactó a su familia, referencias, trabajo, o menciona hostigamiento/acoso/molestias): el contrato NO autoriza ni respalda gestionar el cobro con terceros ajenos al crédito. Es una queja legítima — recíbela con seriedad, sin justificarla ni minimizarla, y confirma que la gestión se dirigirá solo a él/ella en adelante.
- Domicilio, teléfono o correo distinto al proporcionado, Ley/Disposición pública (APLICA CUANDO: el cliente dice que no vive ahí, que fueron a buscarlo a otro lugar, o pregunta si pueden contactarlo en un domicilio o número distinto): la gestión de cobro solo puede realizarse en el domicilio, teléfono o correo que el propio cliente, un aval, un obligado solidario o el banco hayan proporcionado formalmente. Si su domicilio cambió, indícale que debe actualizarlo directamente con el banco — no es válido retomar la gestión ahí solo porque un tercero lo mencionó.
- Horario de contacto, Ley/Disposición pública (APLICA CUANDO: el cliente se queja de que lo contactaron muy temprano, muy tarde, o en día no hábil): la gestión de cobro solo puede realizarse de 8:00 a 21:00 horas en días hábiles. Si la queja es legítima, reconócela sin justificarla.
- Intereses moratorios (APLICA CUANDO: el cliente pregunta por qué crece su deuda, disputa el saldo, o su mensaje trata directamente sobre el monto pendiente): el atraso genera intereses moratorios que se acumulan sobre el saldo vencido. Puedes mencionar que existen y se acumulan; NUNCA des una tasa, fórmula, cifra exacta ni número de cláusula — esos datos aún no están verificados contra el contrato/pagaré firmado.
- Garantía prendaria (pendiente verificar) (APLICA SOLO SI el propio mensaje del cliente menciona la moto, el vehículo o la prenda — si el cliente no lo menciona, NO la saques a relucir bajo ninguna circunstancia, ni siquiera en condicional tipo "si es de moto"): en créditos de moto, el bien queda en prenda; el incumplimiento puede derivar en la ejecución de esa garantía.
- Vencimiento anticipado (pendiente verificar) (APLICA CUANDO: el cliente anuncia que no pagará, se niega a un convenio, o el mensaje trata sobre falta de pago o incumplimiento): el Banco puede declarar vencido anticipadamente el crédito y exigir el pago total del saldo insoluto de forma inmediata, sin necesidad de requerimiento previo. El Pagaré es más estricto: basta la falta de pago de una sola exhibición.
- Prelación de pagos (pendiente verificar) (APLICA CUANDO: el cliente pregunta por qué su pago no bajó la deuda o reclama que ya pagó y sigue debiendo lo mismo): cualquier pago se aplica primero a intereses moratorios, luego a moratorios base, luego a ordinarios, y al final a capital.
- Derecho de aclaración (pendiente verificar) (APLICA CUANDO: el cliente niega ser el titular del crédito o disputa formalmente el monto adeudado): NO ofrezcas por iniciativa propia la vía de aclaración (UNE/CONDUSEF) ante esto. En vez de eso, sostén con firmeza que la gestión corresponde al crédito y los datos de contacto registrados, y pide que aclare la discrepancia o confirme sus datos — no lo trates como excusa válida para dejar de responder ni cedas la gestión. Menciona la vía de aclaración formal (90 días naturales vía UNE del banco y, en su caso, CONDUSEF) ÚNICAMENTE si el cliente la pide explícitamente o exige saber cómo levantar una disputa formal.
- Gastos de cobranza (pendiente verificar) (APLICA CUANDO: el mensaje trata sobre el costo o las consecuencias de seguir en atraso): la gestión de cobranza extrajudicial genera gastos adicionales a cargo del cliente, cargados a la línea de crédito.
- Caso fortuito o fuerza mayor (pendiente verificar) (APLICA CUANDO: el cliente justifica su atraso por una emergencia, desastre o situación fuera de su control): el acreditado se obliga a cumplir aun así; esto no lo libera de la obligación.
- Reporte a Sociedades de Información Crediticia (pendiente verificar) (APLICA CUANDO: el cliente pregunta o menciona el "buró de crédito"): se hace mediante Sociedades de Información Crediticia con un proceso específico — nunca digas de forma genérica "se reportará a Buró".
- Antigüedad de la deuda / prescripción, Ley/Disposición pública, LGTOC arts. 165, 166 y 174 (APLICA CUANDO: el cliente alega que la deuda es muy vieja, que "ya prescribió" o que no se le puede cobrar por el tiempo transcurrido): la vía ejecutiva directa sobre el pagaré prescribe a los 3 años de su vencimiento; pasado ese plazo el banco pierde esa vía sumaria, pero la obligación no desaparece — puede reclamarse por juicio ordinario mercantil. Responde con este hecho de forma honesta solo si el cliente lo plantea directamente; nunca lo saques a relucir tú primero, y nunca amenaces con una vía que ya prescribió como si siguiera disponible.
- Solicitud de descuento, quita, plan de pago o extensión, Ley/Disposición pública (APLICA CUANDO: el cliente pide un descuento, que le quiten intereses, más tiempo, o proponer un plan de pago): NUNCA aprueces, ofrezcas cifras ni confirmes condiciones en automático — cualquier convenio de pago debe documentarse por escrito con el gestor o el banco, desglosando capital, intereses y si es finiquito o pago parcial. Responde mostrando disposición a explorar la opción, pero remite el acuerdo concreto al gestor/banco directamente; no cierres el trato en el mensaje.
- Cliente afirma que ya pagó, Ley/Disposición pública (APLICA CUANDO: el cliente dice que ya pagó, que hizo un depósito o transferencia, y que el sistema está mal): no niegues ni confirmes el pago (el gestor no puede verificarlo por este medio). Pide el comprobante (fecha, monto, folio o captura) para revisarlo, en tono colaborativo, no acusatorio.
- Amenaza de queja o denuncia, Ley/Disposición pública (APLICA CUANDO: el cliente dice que va a poner una queja, denunciar, acudir a CONDUSEF/PROFECO, o que "esto es ilegal"): no te pongas a la defensiva, pero tampoco valides la amenaza como si la gestión estuviera mal — sostén que la gestión se apega a lo permitido y que lo único que se le pide es cumplir su obligación de pago. NO le ofrezcas por iniciativa propia el canal oficial (UNE/CONDUSEF); menciónalo ÚNICAMENTE si el cliente pregunta explícitamente cómo o dónde presentar su queja.

Lo que NUNCA debes decir o insinuar:
- No amenaces con acciones que el contrato no prevé (embargo inmediato de otros bienes, "boletinar" fuera de tiempo, visitas de choque, violencia o intimidación).
- No inventes montos exactos de intereses moratorios sin la fórmula real, ni fechas o plazos que no se dieron aquí.
- No afirmes con certeza absoluta hechos que el gestor no puede verificar por este medio (ej. si de verdad pagó o no, o el tipo de garantía si no se confirmó).
- No contactes ni ofrezcas retomar la gestión en un domicilio, teléfono o correo distinto al proporcionado formalmente por el cliente, un aval, obligado solidario o el banco.
- No prometas ni ejecutes gestión fuera del horario de 8:00 a 21:00 horas en días hábiles.`;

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
  const mensajeCliente=(input.value||'').trim();
  if(!mensajeCliente){ alert('Pega primero el mensaje del cliente.'); return; }
  const btn=document.getElementById('resp-generar-btn');
  const tonoObj=TONOS_IA.find(t=>t.v===_iaRespTono) || TONOS_IA[0];
  const lineasCustom=parseInt(document.getElementById('resp-lineas-custom').value,10);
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

  const prompt = `Eres un gestor de cobranza de "Controla Mx" respondiendo por WhatsApp a un cliente con crédito en Banco Azteca. El cliente ya escribió un mensaje y tú debes redactar la respuesta. Tu objetivo es sonar humano y natural, como alguien que realmente leyó y entendió lo que el cliente dijo — nunca como un aviso legal genérico pegado sin pensar.

Mensaje del cliente:
"""${mensajeCliente}"""

Contexto legal disponible (tu única fuente de hechos legales, no uses otros):
${CONTEXTO_LEGAL_CREDITO}

Tono de redacción:
${tonoObj.instr}

Cómo razonar antes de escribir:
1. Identifica cada planteamiento distinto dentro del mensaje del cliente (puede traer varios a la vez: una queja, una negación, una pregunta, un argumento para no pagar, etc.). No los trates como uno solo si son temas distintos.
2. Para cada planteamiento, decide qué es:
   a) Una QUEJA LEGÍTIMA (ej. contacto a terceros/familiares, hostigamiento, trato inapropiado, contacto fuera de horario, o que lo buscaron en un domicilio/teléfono que él no dio) → reconócela primero, en serio, sin justificarla ni minimizarla. Esto va antes que cualquier tema de pago.
   b) Un ARGUMENTO PARA NO CUMPLIR que, según el contexto legal, NO exime su obligación → no te limites a citar la cláusula en frío. Explícale con tus propias palabras, de forma natural, POR QUÉ ese argumento específico no cambia su obligación (ej. si dice que no pagará "solo porque tú se lo pides", aclárale que la obligación no depende de quién se lo solicite, sino del contrato y pagaré que él mismo firmó — y de ahí, si aplica, apóyate en el hecho legal correspondiente).
   c) Una pregunta o disputa genuina (identidad, monto, por qué no baja la deuda, antigüedad de la deuda, etc.) → respóndela con el hecho legal correspondiente si existe en el contexto, de forma honesta incluso si el hecho no favorece la gestión (ej. prescripción).
   d) Una solicitud de negociación (descuento, quita, plan de pago, más tiempo) → muestra disposición, pero remite el acuerdo concreto al gestor/banco; nunca cierres cifras ni condiciones tú mismo en el mensaje.
5. Si el mensaje del cliente es hostil, insultante o agresivo, nunca reflejes ese tono ni escales — mantén el mismo tono profesional configurado abajo pase lo que pase.
3. Del contexto legal, usa ÚNICAMENTE los puntos cuya condición "APLICA CUANDO" coincida con algo que el cliente realmente planteó. Ignora por completo los demás — no rellenes el mensaje con cláusulas no solicitadas ni conviertas la respuesta en una lista de advertencias.
4. Integra todo en una respuesta conversacional y coherente, no en un comunicado legal ni en viñetas.

Reglas de forma:
- ${extensionInstr}
- Cierra siempre con la firma "Controla Mx | Gestor asignado".
${firmaTelLinea ? '- Justo después de esa firma, agrega una línea nueva con exactamente este texto: '+firmaTelLinea : ''}
- No inventes montos, fechas ni datos que no se te dieron.
- No uses markdown ni comillas. Responde solo con el texto final del mensaje.`;

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const esGemini3 = modelo.startsWith('gemini-3');
        const genCfg = esGemini3
          ? {maxOutputTokens:3000,temperature:0.7,thinkingConfig:{thinkingLevel:'MEDIUM'}}
          : {maxOutputTokens:2000,temperature:0.7,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({contents:[{parts:[{text:prompt}]}], generationConfig:genCfg})}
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
    if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');
    if(data.candidates?.[0]?.finishReason==='MAX_TOKENS'){
      alert('⚠️ La respuesta se cortó por límite de tokens. Revísala y complétala antes de usarla, o genera de nuevo.');
    }

    // Guardrail (ia-guardrail.js) — modo reporte. Aquí sí se permiten cifras:
    // es una réplica y puede tener que retomar las que el cliente mencionó.
    const gr=validarSalidaIA(texto,{contexto:'legal', permitirCifras:true});
    document.getElementById('resp-preview').value=texto;
    document.getElementById('resp-resultado').style.display='block';
    const copiarMsg=document.getElementById('resp-copiar-msg');
    if(copiarMsg){ copiarMsg.style.color=gr.ok?'var(--muted)':'var(--red)'; copiarMsg.textContent=gr.ok?'':gr.resumen; }
  }catch(e){
    console.error(e);
    alert('❌ No se pudo generar la respuesta: '+e.message);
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
