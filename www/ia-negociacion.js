// ═══════════════════════════════════════════════════════════════
// ia-negociacion.js — Generador de seguimiento de negociación (WhatsApp), panel v1 y v2
// window.generarMensajeNegociacionIA
// window.enviarMensajeNegociacionIA / window.guardarMensajeNegociacionIA
// Nunca re-identifica al gestor ni menciona intentos previos de contacto (100% tono positivo).
// Triaje obligatorio de 3 ramas: A) ya pagó, B) disputa sustantiva, C) excusa/evasión.
// ES module. DB/_wk/calidadPago/push vienen del script principal vía puente window.X.
// ═══════════════════════════════════════════════════════════════

import { _iaPanelV2 , segundaVueltaIA } from './ia-shared.js';
import { MODELOS_REDACCION, configGeneracionIA, leerRespuestaIA, pedirConEsperaIA } from './ia-nucleo.js';
import { validarSalidaIA, revisarYCorregirIA, cifrasAutorizadasIA } from './ia-guardrail.js';
import { campoTexto, campoNum, camposRestaurar } from './ia-campos.js';
import {
  BUILD_IA, GEMINI_PROXY_URL, ARMAR_PROMPT_URL, PERSREF, APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG,
  calcularSaldoConvenioIA, variedadRegistrarIA, estiloAleatorioIA, bloqueVariedadIA,
  leerNumeroManualIA, guardarPrevMsgIA, agregarTurnoHistorialIA, obtenerBloqueHistorialIA,
  claveHistorialIA,
  obtenerBloqueNoRepetirIA, renderHistorialNegInfo, _v2Dig, _v2Lbl, fetchConTope,
  pedirFinalIA, finalDelServidorIA, revisionDelServidorIA, etiquetaRevisionIA } from './ia-mensajes.js';

// ── Estado y opciones del Panel v2 (negociación) ──
// La inicialización se DIFIERE al final de la carga (ver ia-shared.js): llamar aquí, a media
// carga, provocaba TDZ ReferenceError con consts declarados más abajo (p. ej.
// EXTENSIONES_NEGOCIACION_IA en renderPanelNeg2) y mataba el script COMPLETO —
// quedaba muerta la ventana Hoy, los botones de WhatsApp y los chips de Ajustes.

// ═══ NEGOCIACIÓN v2 — opciones diseñadas desde cero ═══
// La perilla estrella: "¿Qué contestó?" en chips. Las 5 respuestas clásicas resuelven el
// triaje A/B/C EN CÓDIGO (arbitraje previo, filosofía v2); el texto libre sigue usando el
// triaje completo del modelo. Segunda perilla: MARGEN — cuánta flexibilidad hay ahora mismo,
// incluida la Oferta PAX literal (cifras autorizadas por el dispositivo oficial).
const MARGENES_NEG2 = [
  {v:'flexible', l:'🔓 Flexible (2-3 caminos)'},
  {v:'abono',    l:'🎯 Solo abono hoy'},
  {v:'pax',      l:'📟 Oferta PAX'}
];
const V2N_DEF = { respuesta:'nodinero', detalle:'', margen:'flexible', ofertaPax:'', extension:'normal', fuente:'sin', monto:'' };
let V2N = {...V2N_DEF};

function _v2nRespObj(){ return RESPUESTAS_NEG2.find(x=>x.v===V2N.respuesta)||RESPUESTAS_NEG2[0]; }
function v2nBrief(){
  const c=window.DB[window._wk]||{}; const esRuta=c.tipo==='ruta';
  const rp=_v2nRespObj();
  const mg=(MARGENES_NEG2.find(x=>x.v===V2N.margen)||{}).l;
  const ex=(EXTENSIONES_NEGOCIACION_IA.find(x=>x.v===V2N.extension)||{}).l;
  let cif;
  if(V2N.fuente==='sin') cif='SIN cifras';
  else if(V2N.fuente==='app'){ const calc=calcularSaldoConvenioIA(c); cif=esRuta?'App n/d (ruta) → SIN cifras':(calc>0?('App $'+calc):'App sin datos → SIN cifras'); }
  else { const m=_v2Dig(V2N.monto); cif='PAX '+(m?('$'+m):'sin monto'); }
  const rama=rp.rama?(' · caso '+rp.rama+' resuelto'):' · triaje por el modelo';
  return `${rp.l}${rama} · ${mg} · ${ex} · ${cif}`;
}
function renderPanelNeg2(){
  try{
  const cont=document.getElementById('ia-neg2-panel'); if(!cont) return;
  const c=window.DB[window._wk]||{}; const esRuta=c.tipo==='ruta';
  const calc=calcularSaldoConvenioIA(c);
  const fuentes=[
    {v:'sin', l:'🚫 Sin cifras'},
    {v:'app', l:'🧮 App'+(esRuta?' (ruta: n/d)':(calc>0?(' ≈ $'+calc):' (sin datos)')), off:esRuta},
    {v:'pax', l:'📟 PAX $'}
  ];
  cont.innerHTML =
    _v2Lbl('¿Qué contestó el cliente?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${RESPUESTAS_NEG2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2N.respuesta?' active':''}" onclick="window.v2nSet('respuesta','${o.v}')">${o.l}</button>`).join('')}</div>`+
    `<textarea id="ia-neg2-detalle" rows="2" placeholder="${V2N.respuesta==='otra'?'Pega aquí tal cual lo que dijo…':'Detalle extra de lo que dijo (opcional)…'}" oninput="window.v2nInput('detalle',this)" style="width:100%;margin-top:8px;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;resize:vertical;box-sizing:border-box">${String(V2N.detalle||'').replace(/</g,'&lt;')}</textarea>`+
    _v2Lbl('¿Cuánto margen tienes ahora?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${MARGENES_NEG2.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2N.margen?' active':''}" onclick="window.v2nSet('margen','${o.v}')">${o.l}</button>`).join('')}</div>`+
    (V2N.margen==='pax' ? `<textarea id="ia-neg2-oferta" rows="3" placeholder="Pega TAL CUAL la oferta autorizada que muestra el PAX (montos, descuento, condiciones)…" oninput="window.v2nInput('ofertaPax',this)" style="width:100%;margin-top:8px;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;resize:vertical;box-sizing:border-box">${String(V2N.ofertaPax||'').replace(/</g,'&lt;')}</textarea><div style="font-size:11px;color:var(--muted);margin-top:4px">El mensaje se construye alrededor de esta oferta, sin inventar ni redondear nada.</div>` : '')+
    _v2Lbl('Extensión')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${EXTENSIONES_NEGOCIACION_IA.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2N.extension?' active':''}" onclick="window.v2nSet('extension','${o.v}')">${o.l}</button>`).join('')}</div>`+
    _v2Lbl('Cifras — ¿de dónde salen?')+`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">${fuentes.map(o=>`<button type="button" class="ia-tono-chip${o.v===V2N.fuente?' active':''}"${o.off?' style="opacity:.4" onclick="void(0)"':` onclick="window.v2nSet('fuente','${o.v}')"`}>${o.l}</button>`).join('')}</div>`+
    (V2N.fuente==='pax' ? `<input id="ia-neg2-monto" type="text" inputmode="numeric" placeholder="Saldo pendiente $ (del PAX)" value="${String(V2N.monto||'').replace(/"/g,'&quot;')}" oninput="window.v2nInput('monto',this)" style="width:100%;margin-bottom:6px;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;box-sizing:border-box">` : '')+
    `<div id="ia-neg2-brief" style="margin-top:12px;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px dashed var(--line);font-size:11px;color:var(--muted);font-family:'DM Mono',monospace">Se enviará: ${v2nBrief()}</div>`;
  }catch(e){ console.error('[ConvAU renderPanelNeg2]', e); }
}
window.v2nSet = function(k,v){ V2N[k]=v; renderPanelNeg2(); };
window.v2nInput = function(k,el){ V2N[k]=el.value; const b=document.getElementById('ia-neg2-brief'); if(b) b.textContent='Se enviará: '+v2nBrief(); };


let _iaNegExtension = 'detallado'; // detallado por defecto: se pidió lo más persuasivo/detallista posible
let _iaNegIncluirMonto = true;

// El motor de negociación vive en ia-nucleo-neg.js: es puro y el
// servidor lo importa igual que el teléfono. Aquí queda solo lo que
// necesita navegador — los chips, el estado del panel y el envío.
import {
  EXTENSIONES_NEGOCIACION_IA, ANGULOS_NEGOCIACION_IA, obtenerSemillaVariabilidadNegociacionIA,
  EJEMPLOS_FEWSHOT_NEGOCIACION_IA, EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA, obtenerEjemploFewShotNegociacionIA,
  obtenerArgumentosNegociacionIA, SOLUCIONES_NEGOCIACION_IA, construirBloqueAlternativasNegociacionIA,
  construirBloqueExcusaNegociacionIA, PERFILES_PAGO_NEGOCIACION_IA, obtenerBloquePerfilNegociacionIA,
  obtenerBloqueAvanceNegociacionIA, ESQUELETOS_NEG_IA, CONTRAEJEMPLO_NEG_IA,
  LIMITES_NEG_V2, FORMULAS_PROHIBIDAS_NEG_V2, construirSystemPromptNegV2,
  construirBloqueDatosNegociacionIA,
  construirBloqueRamaResueltaNeg, construirBloqueMargenNeg,
  RESPUESTAS_NEG2,
} from './ia-nucleo-neg.js';

function renderExtensionNegChips(){
  const cont = document.getElementById('ia-neg-extension-chips');
  if(!cont) return;
  cont.innerHTML = EXTENSIONES_NEGOCIACION_IA.map(e=>
    `<button type="button" class="ia-tono-chip${e.v===_iaNegExtension?' active':''}" onclick="window.setExtensionNegIA('${e.v}')">${e.l}</button>`
  ).join('');
}
window.setExtensionNegIA = function(v){ _iaNegExtension = v; renderExtensionNegChips(); };
renderExtensionNegChips();

function renderMontoCheckNeg(){
  const cont = document.getElementById('ia-neg-monto-check');
  if(!cont) return;
  cont.innerHTML = `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ink2);cursor:pointer;user-select:none">
    <input type="checkbox" id="ia-neg-monto-checkbox" ${_iaNegIncluirMonto?'checked':''} onchange="window.setIncluirMontoNegIA(this.checked)" style="width:15px;height:15px;accent-color:#1fa855;cursor:pointer">
    Incluir cifras en el mensaje ($ saldo y cuota)
  </label>`;
}
window.setIncluirMontoNegIA = function(checked){ _iaNegIncluirMonto = checked; };
renderMontoCheckNeg();

window.generarMensajeNegociacionIA = async function(){
  const c=window.DB[window._wk]; if(!c) return;
  const btn=document.getElementById('ia-neg-generar-btn');
  const mensajeCliente=campoTexto('ia-neg-input').trim();

  const extObj=EXTENSIONES_NEGOCIACION_IA.find(e=>e.v===_iaNegExtension) || EXTENSIONES_NEGOCIACION_IA[1];
  let extensionInstr=`El mensaje debe tener ${extObj.instr}.`;

  const cuotaNum=Math.round(c.cuotaSemanal||0);
  const pagosHechos=c.pagosRealizados||0;
  // Saldo blindado (ver calcularSaldoConvenioIA); el monto manual del panel principal manda si viene.
  const montoManualNeg=leerNumeroManualIA('ia-monto-manual');
  let saldoNum = montoManualNeg>0 ? montoManualNeg : calcularSaldoConvenioIA(c);
  // Ruta sin manual → nunca hay saldo. Semanas de atraso NO se usan aquí: el mensaje de
  // negociación es 100% positivo y 'lleva N semanas de atraso' es reproche, no negociación.
  let incluirMontoEfectivoNeg = _iaNegIncluirMonto; // gobierna TODAS las cifras
  // Sin nombreGestor / telefonos / firma: este mensaje continúa una conversación
  // donde esos datos ya se dieron. Ver comentario de construirBloqueDatosNegociacionIA.

  const semillaVariabilidad = obtenerSemillaVariabilidadNegociacionIA();
  let bloqueFewShot = obtenerEjemploFewShotNegociacionIA();
  const bloqueArgumentos = obtenerArgumentosNegociacionIA('tres o cuatro');
  let bloqueAlternativas = construirBloqueAlternativasNegociacionIA();
  // El perfil se calcula aquí y VIAJA a la función: ia-nucleo-neg.js
  // no puede leer window. Mismo dato, calculado en el único lugar que
  // lo tiene.
  const perfilPagoNeg = window.calidadPago(c);
  const bloquePerfilNeg = obtenerBloquePerfilNegociacionIA(c, perfilPagoNeg);   // solo comunicación, casos B/C
  // El bloque de avance se arma MÁS ABAJO, después del bloque v2: ver por qué.
  const bloqueNoRepetirNeg = obtenerBloqueNoRepetirIA(window._wk, 'negociacion'); // helper genérico, clave propia
  const esqueletoNeg = ESQUELETOS_NEG_IA[Math.floor(Math.random()*ESQUELETOS_NEG_IA.length)];
  const estiloAperturaN = estiloAleatorioIA(APERTURAS_ESTILO_NEG);
  const estiloCierreN = estiloAleatorioIA(CIERRES_ESTILO_NEG);
  const bloqueVariedadN = bloqueVariedadIA('neg');
  let bloqueExcusa = mensajeCliente ? construirBloqueExcusaNegociacionIA(mensajeCliente) : '';
  // Memoria de conversación (solo se USA en el prompt v1, ver más abajo) — se lee ANTES de
  // registrar el mensaje de este turno, para no duplicarlo dentro de su propio historial.
  const _claveHistNeg = claveHistorialIA(window._wk); // llave por telefono, unificada con Mensajes Directos
  const bloqueHistorialNeg = obtenerBloqueHistorialIA(_claveHistNeg);
  if(mensajeCliente) agregarTurnoHistorialIA(_claveHistNeg, 'cliente', mensajeCliente);
  renderHistorialNegInfo();
  let bloqueDatos = construirBloqueDatosNegociacionIA(c, cuotaNum, saldoNum, incluirMontoEfectivoNeg);

  // ═ PANEL v2: rama resuelta en código, margen (flexible/abono/PAX) y cifras por fuente ═
  let ramaResuelta=null;
  if(_iaPanelV2){
    const rp=_v2nRespObj(); ramaResuelta=rp.rama;
    const extO=EXTENSIONES_NEGOCIACION_IA.find(e=>e.v===V2N.extension)||extObj;
    extensionInstr=`El mensaje debe tener ${extO.instr}.`;
    const esRuta=c.tipo==='ruta';
    if(V2N.fuente==='app' && !esRuta){ saldoNum=calcularSaldoConvenioIA(c); incluirMontoEfectivoNeg=saldoNum>0; }
    else if(V2N.fuente==='pax'){ saldoNum=_v2Dig(V2N.monto); incluirMontoEfectivoNeg=saldoNum>0; }
    else { saldoNum=0; incluirMontoEfectivoNeg=false; }
    const det=(V2N.detalle||'').trim();
    bloqueExcusa = rp.rama ? construirBloqueRamaResueltaNeg(rp, det) : (det ? construirBloqueExcusaNegociacionIA(det) : '');
    bloqueAlternativas = (rp.rama==='A') ? '' : construirBloqueMargenNeg(V2N.margen, V2N.ofertaPax); // en caso A no se ofrece nada
    // El segundo argumento faltaba SOLO aqui: armarNegociacion si lo pasa.
    // Con el medidor arreglado ya discrimina de verdad, asi que sin el la
    // pantalla ensenaria un ejemplo de 8 lineas para un mensaje de 4 — y
    // entre lo que se le dice y lo que se le ensena, copia lo que ve.
    bloqueFewShot = obtenerEjemploFewShotNegociacionIA(rp.rama==='A' ? 'A' : (rp.rama ? 'BC' : undefined), extensionInstr);
    bloqueDatos = construirBloqueDatosNegociacionIA(c, cuotaNum, saldoNum, incluirMontoEfectivoNeg);
  }

  // ── EL AVANCE SE ARMABA CON EL FLAG DE ANTES DEL PANEL v2 ────────
  // Estaba veinte líneas arriba, o sea con el valor CRUDO de la casilla.
  // El bloque v2 lo recalcula según la fuente del saldo (app / PAX / sin),
  // y ahí es donde puede darse la vuelta.
  //
  // El caso concreto: casilla encendida + fuente 'sin'. El constructor
  // recibe incluirMonto=false y escribe "PROHIBIDO mencionar o deducir
  // cualquier cifra monetaria"; el bloque de avance, armado con el flag
  // viejo, decía en el MISMO prompt "este cliente ya cubrió al menos 41 de
  // los 52 pagos". Una orden y su contraria, a diez líneas de distancia.
  //
  // El servidor no lo tenía: recibe el flag ya resuelto. Otra vez el mismo
  // mensaje distinto según quién contestara.
  const bloqueAvanceNeg = obtenerBloqueAvanceNegociacionIA(c, incluirMontoEfectivoNeg);

  const systemPrompt = _iaPanelV2
    ? construirSystemPromptNegV2({bloqueSituacion:bloqueExcusa, bloqueSalida:bloqueAlternativas, perfilPago:window.calidadPago(c), bloqueAvance:bloqueAvanceNeg, bloqueNoRepetir:bloqueNoRepetirNeg, bloqueVariedad:bloqueVariedadN, esqueleto:esqueletoNeg, estiloApertura:estiloAperturaN, estiloCierre:estiloCierreN, extensionInstr, incluirMonto:incluirMontoEfectivoNeg, rama:ramaResuelta, bloqueFewShot})
    : `[ROL] Eres el gestor de cobranza asignado a esta cuenta, y ya vienes conversando con este cliente por WhatsApp: él ya sabe quién eres, de qué empresa y de qué crédito se trata. En este mensaje tu papel es el de aliado: alguien que está de su lado y quiere ayudarlo a resolver su pago de la forma que más le convenga. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, como el siguiente turno de esa conversación. No eres una IA ni te presentas como tal: eres el gestor.

[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo o ángulo los levanta:
- Trata al cliente de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano y de aliado.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Si ofreces plan de pago, liquidación o reestructura, limítate a mencionar que la posibilidad existe y que los detalles se acuerdan contigo o con el banco — no definas exhibiciones, montos, fechas ni porcentaje de descuento.
- Prohibido acusar al cliente de haber ignorado mensajes anteriores, de no haber respondido, o de haber mentido — esa nunca es la narrativa del mensaje. Si en [EXCUSA O RESPUESTA DEL CLIENTE] te dieron algo que dijo, sí debes reconocerlo y responder directamente a eso, sin ignorarlo.
- Solo puedes comprometer tu ESFUERZO, nunca un RESULTADO. Puedes decir que lo gestionas, que lo intentas, que haces todo lo posible por facilitárselo. NO puedes decir ni insinuar que aceptarás lo que el cliente proponga: prohibidas las fórmulas tipo "me ajusto a lo que usted decida", "usted pone las condiciones", "lo que usted diga se hace", "cualquier fecha está bien", "lo dejamos como usted quiera". Él propone; tú lo gestionas y haces lo posible — la aprobación no depende de ti.
- Prohibido mencionar consecuencias, advertencias, intereses moratorios, buró de crédito o acciones legales de cualquier tipo. Este mensaje es exclusivamente positivo: solo lo que el cliente gana al resolver, nunca lo que arriesga si no lo hace.

[OBJETIVO] Tu objetivo es negociar y persuadir de la forma más efectiva y humana posible para que el cliente se comprometa a pagar hoy. No informas, no adviertes, no das seguimiento neutral: negocias. Preséntate como su aliado, no como su cobrador — alguien con la flexibilidad y las ganas reales de ayudarlo a encontrar la forma de resolver esto, sea cual sea su situación. La persuasión viene de la cercanía, la flexibilidad genuina y mostrarle un camino fácil, nunca de presión ni urgencia forzada.
EXCEPCIÓN: si el [TRIAJE OBLIGATORIO] clasifica su respuesta como caso A (afirma que ya pagó), este objetivo NO aplica en este mensaje. Ahí tu único objetivo es conseguir los datos de su comprobante para verificarlo — no buscas pago ni compromiso de pago.

${bloqueHistorialNeg ? bloqueHistorialNeg+'\n\n' : ''}${bloqueExcusa}

${bloquePerfilNeg ? bloquePerfilNeg+'\n\n' : ''}${bloqueArgumentos}${bloqueAvanceNeg ? '\n\n'+bloqueAvanceNeg : ''}

${bloqueAlternativas}

${bloqueFewShot}${bloqueNoRepetirNeg ? '\n\n'+bloqueNoRepetirNeg : ''}${bloqueVariedadN ? '\n\n'+bloqueVariedadN : ''}

[REGLAS DE FORMATO]
- Este mensaje continúa una conversación que ya existe. El cliente ya sabe quién eres, de qué empresa, de qué crédito se trata y cómo contactarte: todo eso se estableció en el mensaje anterior. Repetirlo lo delata como texto automatizado.
- NO te presentes ni menciones tu nombre, "Controla Mx", "Banco Azteca", el número de cliente ni ningún teléfono de contacto. Nada de eso va en este mensaje.
- NO cierres con firma de ningún tipo ("Controla Mx | Gestor asignado" u otra). En una conversación en curso de WhatsApp nadie firma cada mensaje: se responde y ya.
- Empieza directo en el tema, con calidez. Puedes usar su nombre si aporta cercanía, pero nunca como parte de un saludo de presentación.
- Termina con la pregunta o el ofrecimiento, sin despedidas protocolarias.
- Los montos llegan como número simple; en el mensaje final preséntalos como moneda mexicana (ej. 1050 → $1,050).
${incluirMontoEfectivoNeg ? '- Si mencionas el saldo pendiente, preséntalo como lo que muestra tu registro (ej. "su cuenta muestra un saldo de $X"), nunca como cifra absoluta e indiscutible: si el cliente hizo un pago muy reciente aún no reflejado, el mensaje debe seguir siendo correcto. En el caso A del [TRIAJE OBLIGATORIO] no menciones el saldo en absoluto.' : '- En este mensaje está PROHIBIDO mencionar cualquier saldo pendiente, monto de atraso o total adeudado — no lo recibiste y no debes calcularlo ni deducirlo de otros datos. PROHIBIDO también mencionar cualquier otra cifra monetaria, incluida la cuota semanal: este mensaje va SIN cifras — ancla lo concreto en su día de pago.'}
- Cierra pidiendo un compromiso concreto (cuánto y para cuándo), pero en tono de invitación, nunca de exigencia. En el caso A del [TRIAJE OBLIGATORIO] esta regla NO aplica: ahí cierras pidiendo los datos de su comprobante, sin pedir cantidad ni fecha de pago.

[INSTRUCCIÓN DE REDACCIÓN] Tu guía de estilo para ESTE mensaje:
- TONO Y REGISTRO: Cálido, cercano y colaborativo — como alguien genuinamente interesado en ayudar, nunca protocolario ni distante. Reconoce con naturalidad que las cosas a veces se complican, sin sonar condescendiente ni compasivo de más.
- LONGITUD: ${extensionInstr}
- ÁNGULO: ${semillaVariabilidad} (define en qué se apoya el mensaje, no su registro: el registro lo manda el TONO de arriba).
- ESTRUCTURA (solo casos B y C): sigue este orden de ideas: ${esqueletoNeg}. En el caso A del [TRIAJE OBLIGATORIO] ignora esta estructura y sigue el patrón del triaje.
- APERTURA: ${estiloAperturaN}
- ESTILO DEL CIERRE: ${estiloCierreN} (la sustancia del cierre la manda la regla de FORMATO según la rama: en caso A, se pide el comprobante con este mismo estilo).
- VARIACIÓN: escribe como lo haría el gestor en el momento, no como plantilla. Trata al cliente de USTED en todo el mensaje. Alterna sinónimos naturales de "pago"/"resolver": abono, regularizar, ponerse al corriente, cubrir, apoyar. Está prohibido usar estas fórmulas, que delatan un texto automatizado o suenan a guion de call center: "Espero que se encuentre bien", "Entiendo perfectamente su situación", "Comprendo su situación", "Estoy aquí para ayudarlo", "Quiero recordarle", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Estamos para servirle", "No dude en contactarme", "Atentamente", "Sin más por el momento", "Por medio del presente".

[EJEMPLO — ASÍ NO] Esto es exactamente lo que NO debes producir (se re-presenta, firma, acusa de no responder, usa guion de call center y exige todo-o-nada — todo lo que este mensaje tiene prohibido). Tu mensaje no debe parecerse a esto en nada:
${CONTRAEJEMPLO_NEG_IA}

[CHECKLIST FINAL] Antes de emitir, verifica en silencio y corrige lo que falle:
1. Sin presentación, sin nombres de empresa o banco, sin número de cliente, sin teléfonos y SIN firma.
2. Todo el mensaje trata al cliente de usted, sin un solo tuteo.
3. No aparece ninguna cifra que no esté en [DATOS_CLIENTE], ni ningún monto calculado o deducido.
4. El cierre corresponde a la rama del triaje: casos B/C piden compromiso (cuánto y para cuándo) como invitación; caso A pide SOLO los datos del comprobante.
5. No acusa al cliente de ignorar mensajes ni promete resultados — solo esfuerzo — y no aparece ninguna fórmula prohibida ni el patrón del EJEMPLO — ASÍ NO.

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá el cliente. Sin introducciones tipo "Aquí tienes el mensaje", sin notas al pie, sin markdown y sin comillas envolviendo el texto. Empieza directo en el tema (nunca con "Hola, soy..." ni saludo de presentación).`;

  const userPrompt = bloqueDatos;
  console.log('[ConvAU IA/neg] incluirMonto=', _iaNegIncluirMonto, 'efectivo=', incluirMontoEfectivoNeg, 'saldo=', saldoNum); console.log('[ConvAU IA/neg] systemPrompt:\n'+systemPrompt); console.log('[ConvAU IA/neg] userPrompt:\n'+userPrompt); // diagnóstico: ver EXACTAMENTE qué se envió

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    // ── SERVIDOR PRIMERO, TELÉFONO COMO RESPALDO ──────────────────
    // Mismo camino que la ficha y el panel de envío. Lo que se gana:
    // corregir la redacción del triaje A/B/C —donde vive lo que está
    // PROHIBIDO decirle a alguien que afirma que ya pagó— pasa a ser un
    // despliegue de Netlify en vez de un APK que todos los gestores
    // tienen que instalar.
    //
    // SOLO PARA EL PANEL v2. El camino v1 arma su prompt aquí abajo con
    // una plantilla propia que no vive en ia-nucleo-neg.js; mandarlo al
    // servidor daría otro mensaje, no el mismo por otra ruta.
    let data=null, lastErr=null, viaServidor=false;
    let _srvSys='', _srvUser='';   // los prompts reales, si contesto el servidor
    let _srvFinal=null;            // v417: el texto ya revisado por el servidor
    if(_iaPanelV2){
      try{
        const ctrl=new AbortController();
        const reloj=setTimeout(()=>ctrl.abort(), 12000);   // 12 s y se usa lo de aquí
        const resS=await fetchConTope(ARMAR_PROMPT_URL, {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
          body: JSON.stringify({
            tipo:'negociacion',
            cliente: c,
            opciones: {
              respuesta:V2N.respuesta, detalle:(V2N.detalle||'').trim(),
              margen:V2N.margen, ofertaPax:V2N.ofertaPax,
              extension:V2N.extension,
              incluirMonto:incluirMontoEfectivoNeg, montoManual:saldoNum,
              perfil:perfilPagoNeg
            },
            memoria: { noRepetir:bloqueNoRepetirNeg, variedad:bloqueVariedadN },
            // El monto manual de la ficha: esta pantalla lo autoriza como
            // cifra (ver cifrasEsperadas abajo) y hasta la v416 no viajaba,
            // así que el servidor no podría revisar igual que aquí.
            ...pedirFinalIA({ montoManualFicha: montoManualNeg })
          })
        }, 30000);
        clearTimeout(reloj);
        const js=await resS.json();
        if(js && js.gemini && !js.gemini.error){
          data=js.gemini; viaServidor=true;
          // La segunda vuelta corrige contra el prompt que escribio el texto,
          // no contra el que armo el telefono. Ver la nota en ia-mensajes.js.
          if(typeof js.systemPrompt==='string' && js.systemPrompt) _srvSys=js.systemPrompt;
          if(typeof js.userPrompt==='string' && js.userPrompt) _srvUser=js.userPrompt;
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
        const esGemini3 = modelo.startsWith('gemini-3');
        // maxOutputTokens MÁS ALTO que en generarMensajeIA a propósito: allá el
        // tope es 12 líneas y el comentario dice "bajado porque el mensaje final
        // es corto"; aquí el tope es 14 líneas y el mensaje desarrolla excusa +
        // alternativas + argumentos, así que 400 truncaba a media frase.
        // En gemini-3, el thinking (aunque sea LOW) consume del mismo presupuesto
        // ANTES de escribir texto visible, por eso su margen es mayor.
        const genCfg = configGeneracionIA('negociacion', modelo);
        // Una cuota llena no es un fallo definitivo: es un fallo con hora.
        // El 429 no lo provoca el contenido sino el reloj, asi que el
        // reintento repite la MISMA peticion. Ver pedirConEsperaIA en
        // ia-nucleo.js: antes, el `continue` de abajo avanzaba al
        // siguiente modelo de una lista de UNO y se rendia al instante.
        const _cuerpoIA=JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{parts:[{text:userPrompt}]}], generationConfig:genCfg});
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

    // Concatenar TODOS los parts que no sean 'thought' (mismo fix que en generarMensajeIA:
    // con gemini-3 el pensamiento puede ocupar parts[0]).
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

    // Si el modelo se queda sin presupuesto, el texto llega cortado a media
    // frase. Sin este aviso el corte pasa desapercibido y se envía así al cliente.
    if(_srvFinal ? _srvFinal.cortado : _r.cortado){
      window._iaAvisar('⚠️ El mensaje se cortó por límite de tokens. Revísalo y complétalo antes de enviar, o genera de nuevo con una extensión más corta.');
    }

    guardarPrevMsgIA(window._wk, 'negociacion', texto); // memoria anti-repetición del modo negociación
    variedadRegistrarIA('neg', texto);
    // Guardrail (ia-guardrail.js) — modo reporte.
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    // v417: la revisión del servidor, si llegó completa; si no, la de aquí.
    const _rev = _srvFinal ? revisionDelServidorIA(_srvFinal) : await revisarYCorregirIA(texto, {contexto:'negociacion', permitirCifras:incluirMontoEfectivoNeg,
                                       // Los pagos del bloque de avance: el prompt le ORDENA
                                       // escribir "ya cubrió al menos N de los M". Con planes de
                                       // tres dígitos el guardrail los marcaba como inventados y
                                       // se pagaba una segunda vuelta por un mensaje correcto.
                                       cifrasEsperadas:cifrasAutorizadasIA(saldoNum, cuotaNum, montoManualNeg, V2N.ofertaPax,
                                                                           c && c.numCliente, c && c.pagosRealizados, c && c.numeroPagos)}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:[{parts:[{text:(_srvUser||userPrompt)}]}],
                       genCfg:configGeneracionIA('negociacion', MODELOS_REDACCION[0]),
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    const dbgNeg=document.getElementById('ia-neg-debug-linea');
    if(dbgNeg) dbgNeg.textContent = `${gr.resumen} · ${BUILD_IA} · ${viaServidor?'servidor':'teléfono'}${etiquetaRevisionIA(!!_srvFinal)}${_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª sin éxito'):''} · ${_iaPanelV2?('panel v2 · '+(ramaResuelta?('caso '+ramaResuelta+' resuelto'):'triaje modelo')+' · '+V2N.margen+' · '):''}checkbox saldo: ${_iaNegIncluirMonto?'✓':'✗'} · manual leído: ${montoManualNeg>0?'$'+montoManualNeg:'—'} · enviado al modelo: ${incluirMontoEfectivoNeg?'saldo $'+saldoNum:'SIN saldo'}`;
    document.getElementById('ia-neg-preview').value=texto;
    document.getElementById('ia-neg-resultado').style.display='block';
    document.getElementById('ia-neg-guardar-msg').textContent='';
  }catch(e){
    console.error(e);
    window._iaAvisar('❌ No se pudo generar el mensaje: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.enviarMensajeNegociacionIA=function(){
  const c=window.DB[window._wk]; if(!c) return;
  const texto=document.getElementById('ia-neg-preview').value.trim();
  if(!texto){window._iaAvisar('No hay mensaje para enviar.');return;}
  // Ver enviarMensajeIA: el teléfono puede faltar y reventaba en silencio.
  window.abrirWhatsAppTexto(String(c.telefono||''), texto);
  agregarTurnoHistorialIA(claveHistorialIA(window._wk), 'gestor', texto);
  renderHistorialNegInfo();
};

window.guardarMensajeNegociacionIA=async function(){
  const texto=document.getElementById('ia-neg-preview').value.trim();
  const msg=document.getElementById('ia-neg-guardar-msg');
  if(!texto){msg.style.color='var(--red)'; msg.textContent='⚠️ No hay mensaje para guardar.'; return;}
  try{
    await window.push(PERSREF, {texto, etapa:'negociacion', tono:'negociacion', fecha:Date.now()});
    msg.style.color='var(--green)'; msg.textContent='✅ Plantilla guardada. Ya aparece abajo para reusarla.';
    setTimeout(()=>{ if(msg.textContent.includes('guardada')) msg.textContent=''; },3500);
  }catch(e){
    console.error(e);
    msg.style.color='var(--red)'; msg.textContent='❌ Error al guardar. Intenta de nuevo.';
  }
};

// ── Reset del panel de negociación (llamado desde resetPanelIA en ia-mensajes.js al
// cambiar de cliente). Se expone como función en vez de dejar que otro módulo reasigne
// V2N/_iaNegExtension/_iaNegIncluirMonto directamente: en ESM real los bindings importados
// son de solo lectura para quien los importa, solo el dueño (este archivo) puede reasignarlos. ──
export function resetPanelNegociacionIA(){
  V2N = {...V2N_DEF};
  _iaNegExtension = 'detallado'; renderExtensionNegChips();
  _iaNegIncluirMonto = true; renderMontoCheckNeg();
}

// ── Exports ESM reales, consumidos por ia-mensajes.js e ia-directos.js. ──
// ── Exports para Mensajes Directos ──
// La negociación de Mensajes Directos REUTILIZA estas piezas en vez de copiarlas. Es deliberado:
// lo que se duplicaría son los guardarraíles legales (triaje A/B/C, prohibición de tuteo, veto a
// terceros, esfuerzo-no-resultado). Dos copias derivan con el tiempo, y aquí derivar es riesgo de
// cumplimiento, no deuda técnica. construirSystemPromptNegV2 ya era una función pura sin ninguna
// referencia al objeto cliente, así que sirve tal cual para contactos que no están en la base.
export { renderPanelNeg2, construirSystemPromptNegV2, construirBloqueExcusaNegociacionIA,
         construirBloqueAlternativasNegociacionIA, obtenerEjemploFewShotNegociacionIA,
         EXTENSIONES_NEGOCIACION_IA, ESQUELETOS_NEG_IA };
