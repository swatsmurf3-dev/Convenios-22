// ═══════════════════════════════════════════════════════════════
// ia-negociacion.js — Generador de seguimiento de negociación (WhatsApp), panel v1 y v2
// window.generarMensajeNegociacionIA
// window.enviarMensajeNegociacionIA / window.guardarMensajeNegociacionIA
// Nunca re-identifica al gestor ni menciona intentos previos de contacto (100% tono positivo).
// Triaje obligatorio de 3 ramas: A) ya pagó, B) disputa sustantiva, C) excusa/evasión.
// ES module. DB/_wk/calidadPago/push vienen del script principal vía puente window.X.
// ═══════════════════════════════════════════════════════════════

import { _iaPanelV2 } from './ia-shared.js';
import { validarSalidaIA } from './ia-guardrail.js';
import {
  BUILD_IA, GEMINI_KEY_WA, PERSREF, APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG,
  calcularSaldoConvenioIA, variedadRegistrarIA, estiloAleatorioIA, bloqueVariedadIA,
  leerNumeroManualIA, guardarPrevMsgIA, agregarTurnoHistorialIA, obtenerBloqueHistorialIA,
  claveHistorialIA,
  obtenerBloqueNoRepetirIA, renderHistorialNegInfo, _v2Dig, _v2Lbl
} from './ia-mensajes.js';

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
const RESPUESTAS_NEG2 = [
  {v:'nodinero', l:'💸 No tiene dinero', rama:'C', txt:'Dice que no tiene dinero, que no le alcanza en este momento.'},
  {v:'luego',    l:'📅 “Luego / otra semana”', rama:'C', txt:'Dice que pagará después: la próxima semana, luego, que le den chance.'},
  {v:'yapago',   l:'✅ “Ya pagué”', rama:'A', txt:'Afirma que ya realizó el pago.'},
  {v:'nomia',    l:'🙅 “Esa deuda no es mía”', rama:'B', txt:'Afirma que esa deuda no es suya o disputa el cobro de fondo.'},
  {v:'molesto',  l:'😤 Molesto / “deje de buscar”', rama:'C', txt:'Se muestra molesto por los mensajes y pide que dejen de buscarlo.'},
  {v:'otra',     l:'✍️ Otra (texto libre)', rama:null, txt:''}
];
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

// ── Extensiones propias: NO reutiliza EXTENSIONES_IA. Las de allá están
// calibradas para un aviso (2-3 líneas basta para informar); aquí el piso es
// más alto porque un mensaje de negociación necesita espacio para reconocer
// la excusa, ofrecer alternativas y cerrar — en 2 líneas no cabe negociar.
const EXTENSIONES_NEGOCIACION_IA = [
  {v:'corto',     l:'✂️ Corto',     instr:'4 a 5 líneas: reconocer lo que dijo, una alternativa y el cierre'},
  {v:'normal',    l:'📄 Normal',    instr:'6 a 9 líneas, con espacio para dos alternativas y un argumento'},
  {v:'detallado', l:'📚 Detallado', instr:'10 a 14 líneas, desarrollando las alternativas y el acompañamiento con calma'}
];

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

// ── Ángulos exclusivos de negociación: todos parten de la postura de aliado.
// No hay "etapas" aquí (no aplica visita/seguimiento/última): es un solo
// contexto, siempre de colaboración, nunca de atraso constatado.
const ANGULOS_NEGOCIACION_IA = [
  'Apóyate sobre todo en ofrecerte como el puente que le facilita resolver esto sin complicaciones.',
  'Apóyate sobre todo en mostrarle que hay más de un camino para resolverlo y que juntos pueden encontrar el que le acomode.',
  'Apóyate sobre todo en quitarle la carga: que sienta que tú te encargas de lo difícil, él solo dice qué le funciona.',
  'Apóyate sobre todo en la calma: no hay prisa ni presión, solo la disposición de resolverlo cuando él pueda.',
  'Apóyate sobre todo en la cercanía: háblale como alguien que quiere verlo salir adelante con su crédito.',
  'Apóyate sobre todo en la sencillez: resolverlo hoy puede ser tan fácil como contestar este mensaje.'
];
function obtenerSemillaVariabilidadNegociacionIA(){
  return ANGULOS_NEGOCIACION_IA[Math.floor(Math.random()*ANGULOS_NEGOCIACION_IA.length)];
}

// ── Few-shot exclusivo: mismo principio que EJEMPLOS_FEWSHOT_IA (variantes
// rotadas, ninguna cita monto, no copiar orden) pero aquí NINGUNA variante
// abre con saludo/presentación ni cierra con firma, teléfono o número de
// cliente — el mensaje continúa una conversación donde eso ya se dio. Esto es
// crítico: el few-shot funciona clonando el patrón, así que un ejemplo firmado
// haría que el modelo firme aunque las REGLAS DE FORMATO lo prohíban.
//
// Por esa misma razón se emiten DOS patrones etiquetados, no uno: los ejemplos
// normales cierran pidiendo cantidad, que es exactamente lo que el caso A del
// triaje prohíbe. Si solo se mandara un ejemplo normal, el few-shot arrastraría
// al modelo a pedir dinero a quien acaba de decir que ya pagó — la instrucción
// diría una cosa y el patrón mostraría la contraria. Se manda uno de cada rama
// y el triaje decide cuál clonar.
const EJEMPLOS_FEWSHOT_NEGOCIACION_IA = [
  `"Le quiero ayudar a resolver esto de la forma más fácil para usted, [Nombre]. Si hoy le alcanza para un abono, con gusto se lo recibo, o si prefiere, vemos juntos un plan que se ajuste a lo que tiene disponible. ¿Qué cantidad le queda bien para empezar?"`,
  `"Quiero que encontremos juntos la mejor forma de dejar su cuenta al corriente, [Nombre]: puede abonar lo que tenga disponible ahora, o si prefiere, revisamos un plan para irlo cubriendo poco a poco. Usted me dice qué le queda mejor y yo me encargo del resto."`,
  `"[Nombre], sigo con toda la disposición de ayudarlo a resolver esto de la forma que más le convenga: un abono parcial hoy, un plan a su medida, o si ya quiere cerrar el tema, reviso qué se puede hacer. Dígame nada más con qué cantidad y para cuándo, y me pongo a moverlo."`
];

// Patrones para el caso A: ninguno pide dinero, ninguno ofrece alternativas,
// ninguno duda del cliente y ninguno promete que el pago quedará aplicado.
// Todos cierran pidiendo el comprobante, que es el objetivo real de esa rama.
const EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA = [
  `"Gracias por decírmelo, [Nombre], y qué bueno que conserva su ticket. Páseme por favor la fecha, el monto y en qué tienda lo hizo, o una foto del comprobante si la tiene a la mano, y con eso rastreo el movimiento de mi lado."`,
  `"Le agradezco el dato, [Nombre]. Para poder buscar ese pago necesito el folio del ticket o, si lo tiene más fácil, una foto del comprobante con la fecha. En cuanto me lo pase lo checo y le confirmo qué encontré."`,
  `"Qué bien que lo tiene documentado, [Nombre]. Mándeme el comprobante del sábado — con la fecha y el monto me basta para empezar a rastrearlo — y en cuanto lo revise le digo cómo va."`
];

function obtenerEjemploFewShotNegociacionIA(rama){
  const normal = EJEMPLOS_FEWSHOT_NEGOCIACION_IA[Math.floor(Math.random()*EJEMPLOS_FEWSHOT_NEGOCIACION_IA.length)];
  const yaPago = EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA[Math.floor(Math.random()*EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA.length)];
  // Panel v2: cuando la rama ya viene resuelta en código, se manda SOLO el patrón de esa rama
  // (mandar el otro invitaría al modelo a clonarlo por error).
  if(rama==='A') return `[PATRÓN DE REFERENCIA] La situación ya está clasificada como caso A (afirma que ya pagó). Muestra del registro y del cierre — pide el comprobante y NO menciona pago ni alternativas. No copies su saludo, orden ni longitud:\n${yaPago}`;
  if(rama==='BC') return `[PATRÓN DE REFERENCIA] La situación ya está clasificada (excusa, negativa o disputa). Muestra del registro y del cierre — pivotea a una salida. No copies su saludo, orden ni longitud:\n${normal}`;
  return `[PATRONES DE REFERENCIA] Dos muestras del registro y del cierre según la rama del [TRIAJE OBLIGATORIO]. Usa SOLO la que corresponda a la categoría que detectaste. Tómalas como muestra del tono, no como plantilla: no copies su orden de ideas ni su longitud (la longitud la manda la INSTRUCCIÓN DE REDACCIÓN), y tu mensaje debe sonar distinto.

· Si es caso B o C (excusa, negativa, dilación, disputa) — patrón que pivotea a una salida:
${normal}

· Si es caso A (afirma que ya pagó) — patrón que pide el comprobante y NO menciona pago ni alternativas:
${yaPago}`;
}

// ── Argumentos exclusivos de negociación: pool completamente distinto al de
// obtenerArgumentosIA (mensaje normal / cobranza). Ese otro pool solo tiene
// 5 categorías (moratorio, historial, calendario, tranquilidad, propiedad);
// si negociación reutilizara las mismas, un cliente que recibió el mensaje
// de cobranza vería el mismo argumento reciclado casi textual en el de
// negociación. Aquí el enfoque es distinto a propósito: no son los "5 Puntos
// del Crédito" del manual, son compromisos de servicio que el gestor puede
// prometer directamente (sencillez del trámite, que el cliente decide los
// términos, que puede empezar hoy, que sigues disponible después) — nunca
// promesas sobre lo que decide el banco.
function obtenerArgumentosNegociacionIA(cuantos, soloLista){
  const pick = a => a[Math.floor(Math.random()*a.length)];
  const FACETAS_NEGOCIACION = [
    [ // 1 · sencillez / cero trámite pesado para él
      'no necesita hacer ningún trámite complicado — usted solo me dice con qué cantidad puede responder y yo me encargo de gestionarlo con el banco',
      'de su parte no hay papeleo ni vueltas: solo indíqueme qué le funciona y yo me encargo del resto',
      'esto se resuelve sin que tenga que moverse ni hacer trámites — nada más dígame qué cantidad y yo lo gestiono',
      'no tiene que preocuparse por el trámite, eso corre por mi cuenta — usted solo confirma qué le acomoda'
    ],
    [ // 2 · autonomía / él propone, tú gestionas (nunca prometas aceptar sus términos:
      //     eso lo decide el banco. El compromiso es de ESFUERZO, no de resultado)
      'usted decide qué forma le acomoda más, no hay una única manera de resolverlo — dígamela y hago todo lo posible por gestionarla',
      'aquí no hay una sola opción obligatoria: propóngame el camino que mejor le quede y yo veo cómo facilitárselo',
      'la decisión de cómo plantearlo es suya, yo solo le muestro las opciones y me encargo de mover lo que esté de mi lado',
      'no tiene que ajustarse a una sola forma — dígame qué le conviene más y trabajo para que se pueda'
    ],
    [ // 3 · empezar hoy sin esperar el total
      'no tiene que esperar a juntar todo ni a la próxima semana — puede resolver una parte hoy y seguir después',
      'puede arrancar hoy mismo con lo que tenga disponible, sin necesidad de esperar a completar el total',
      'no hace falta que junte el total de una vez, hoy mismo puede dar el primer paso con lo que tenga',
      'esto se puede empezar a resolver hoy, sin esperar a tener todo el dinero reunido'
    ],
    [ // 4 · acompañamiento después del primer paso
      'y después de este primer paso, sigo disponible para lo que necesite ajustar sobre la marcha',
      'esto no termina en un solo mensaje: seguimos en contacto para ir ajustando lo que haga falta',
      'una vez que arrancamos, quedo pendiente para resolver cualquier duda que le surja después',
      'aquí no lo dejo solo después del primer paso: seguimos viendo juntos cómo avanza'
    ],
    [ // 5 · trato directo y personal, sin saltarse al banco
      'esto lo coordinamos usted y yo directamente — yo me encargo de gestionar lo demás con el banco',
      'no necesita tratar el tema con nadie más, yo soy su punto de contacto y me encargo de todo lo demás',
      'aquí me tiene disponible directamente a mí para resolverlo, y yo me encargo de la parte que le toca al banco',
      'lo manejamos entre usted y yo: usted me dice qué le funciona y yo me encargo de gestionarlo'
    ]
  ];
  const args = FACETAS_NEGOCIACION.map(pick);
  if(soloLista) return args.slice(0,3); // builder v2: lista cruda para su brief
  const usa = cuantos || 'tres o cuatro';
  return `[ARGUMENTOS DE CONVENCIMIENTO] Aplica solo en los casos B y C del [TRIAJE OBLIGATORIO]; en el caso A (afirma que ya pagó) ignora este bloque por completo — no hay nada que convencer hasta aclarar el pago. Por qué le conviene a él resolver esto contigo. Apóyate en ${usa} — los que embonen con el ÁNGULO indicado más abajo. No los enumeres ni los uses todos:\n${args.map(x=>'- '+x).join('\n')}\nUsa estos argumentos SIEMPRE en positivo. Al reformularlos con tus palabras, mantén el compromiso en ESFUERZO ("lo gestiono", "hago lo posible", "veo cómo facilitárselo") y nunca lo conviertas en garantía ("me ajusto a lo que decida", "usted pone las condiciones"): nunca prometas decisiones del banco, descuentos, plazos ni condiciones específicas — eso queda para cuando se acuerden los detalles.`;
}

// ── Alternativas propias: NO reutiliza SOLUCIONES_IA. Las de allá están
// redactadas como "alternativa a ofrecer" desde la postura del que cobra
// ("Ofrece que el cliente abone…"); aquí se redactan desde la postura del
// aliado que se pone a disposición. Los guardrails legales son los mismos y
// no se relajan: nunca exhibiciones, montos, fechas ni % de descuento.
//
// Cada alternativa rota entre 4 redacciones, igual que FACETAS_NEGOCIACION.
// Antes tenía UNA redacción fija cada una y se pasaban las 5 siempre: el
// modelo leía exactamente el mismo bloque en cada generación y devolvía la
// misma frase calcada ("puedo gestionar una revisión para ver si existe
// alguna posibilidad de ajuste en las condiciones actuales"). Era el único
// bloque del prompt sin variación — de ahí que fuera lo único que se repetía.
const SOLUCIONES_NEGOCIACION_IA = [
  {
    l:'Abono parcial',
    v:[
      'que ponga hoy la cantidad que traiga, sin mínimo y sin condición — lo que sea sirve para arrancar',
      'que no hace falta el total: con lo que trae hoy ya se puede dar el primer paso',
      'que abone lo que alcance, aunque sea poco — no hay cantidad mínima para empezar',
      'que cualquier cantidad que pueda dar hoy ya cuenta y ya mueve su cuenta',
      'que esto no es todo o nada: puede entregar una parte ahora y seguir después',
      'que lo que traiga en la bolsa hoy sirve — no tiene que ser la cuota completa',
      'que no espere a juntar la cantidad exacta; con lo que tenga ahorita ya se puede registrar algo',
      'que un pago chico hoy vale más que uno grande que nunca llega'
    ]
  },
  {
    l:'Plan a su medida',
    v:[
      'que se puede partir en pagos acomodados a su situación; los detalles los acuerdan entre ustedes, nunca cierres número de pagos, montos ni fechas',
      'que no tiene que ser de un solo golpe: se puede repartir de forma que le quede — sin definirle tú en cuántas partes ni de a cuánto',
      'que hay forma de irlo cubriendo por partes según lo que aguante su bolsillo; los términos se ven después, no los fijes aquí',
      'que se puede armar algo a su medida en lugar de exigirle todo junto — sin prometer cuántos pagos ni de qué tamaño',
      'que se puede acomodar a como le entra el dinero — sin que tú definas el calendario',
      'que en vez del bulto completo se puede ver algo escalonado; los números se acuerdan luego, no aquí',
      'que hay manera de repartirlo para que no le pegue de un jalón — sin cerrar tú ninguna cifra',
      'que entre los dos se puede diseñar algo que sí aguante pagar, sin que comprometas montos ni plazos'
    ]
  },
  {
    l:'Liquidación',
    v:[
      'que si quiere cerrar el tema de una vez, puedes revisar si aplica algo por cierre de cuenta — nunca confirmes que aplica, ni porcentaje ni monto, solo que lo consultas',
      'que si prefiere terminar con esto de golpe, tú preguntas qué se puede hacer por cerrar — sin adelantar que habrá beneficio ni de cuánto',
      'que si le interesa liquidarlo completo, lo checas — pero jamás digas que hay descuento ni des una cifra',
      'que si quiere cerrarlo ya, tú averiguas las condiciones de cierre — sin prometer rebaja alguna',
      'que si quiere dejar de cargar con esto, tú preguntas qué opciones hay para cerrarlo — sin adelantar ninguna',
      'que si su idea es pagarlo todo y olvidarse, tú consultas cómo quedaría — nunca digas que le van a rebajar',
      'que si le interesa el cierre total, levantas la consulta — sin mencionar descuentos ni cantidades',
      'que si prefiere zanjarlo completo, tú averiguas qué se puede hacer — no anticipes el resultado'
    ]
  },
  {
    l:'Revisión de condiciones',
    v:[
      'que puedes escalar su caso para que revisen un ajuste a las condiciones — no sugieras cuáles serían ni prometas que lo aprueban',
      'que hay forma de pedir que le echen un ojo a cómo quedó armado su crédito, sin garantizarle que cambie nada',
      'que su caso se puede mandar a revisión — sin insinuar qué saldría de ahí ni que salga a su favor',
      'que puedes levantar la solicitud para que lo revisen; el resultado no depende de ti y no lo prometas',
      'que si siente que las condiciones no le cuadran, tú lo reportas para que lo analicen — sin prometer que cambie',
      'que se puede pedir que alguien más revise su caso — no adelantes qué dirían ni que le favorezca',
      'que tú puedes hacer llegar su situación a quien decide — sin garantizar respuesta ni el sentido de ella',
      'que hay canal para pedir que revaloren su caso; lo que resuelvan no está en tus manos'
    ]
  },
  {
    l:'Fecha que le acomode',
    v:[
      'que si hoy no puede, él mismo proponga el día que sí le funcione y tú lo gestionas — no prometas de antemano que cualquier fecha se acepta',
      'que te diga qué día le cae mejor y tú lo mueves — sin comprometerte a que se apruebe la fecha que sea',
      'que si hoy no se puede, que te diga cuándo sí y tú lo intentas acomodar — sin garantizar la fecha',
      'que ponga él la fecha que le funcione y tú ves cómo gestionarla — nunca des el sí por adelantado',
      'que si esta semana no se puede, que te diga cuál sí y tú lo llevas — sin dar el sí por sentado',
      'que le preguntes directamente qué día le queda y tú lo tramitas — sin prometer que se lo respetan',
      'que él marque el momento que le sirva y tú lo propones donde toca — sin asegurar que lo aceptan',
      'que si hoy le queda imposible, que te diga cuándo puede y tú lo canalizas — la aprobación no es tuya'
    ]
  }
];

// ── Menú de alternativas: a diferencia de generarMensajeIA (que preselecciona
// UNA de SOLUCIONES_IA antes de generar), aquí se pasan varias al modelo para
// que arme el mensaje mostrando flexibilidad real, sin exponerlas como lista
// fría. Se manda un subconjunto barajado (3 o 4 de las 5) en vez de las 5
// siempre: si el menú fuera idéntico en cada generación, la misma alternativa
// aparecería en todos los mensajes. Los guardrails de cada variante (sin
// fechas/montos/porcentajes) se heredan tal cual — no se relajan aquí.
function construirBloqueAlternativasNegociacionIA(){
  const baraja = [...SOLUCIONES_NEGOCIACION_IA];
  for(let i=baraja.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [baraja[i],baraja[j]]=[baraja[j],baraja[i]];
  }
  const cuantas = 3 + Math.floor(Math.random()*2); // 3 o 4 de las 5
  const opciones = baraja.slice(0,cuantas).map(o=>({
    l:o.l,
    instr:o.v[Math.floor(Math.random()*o.v.length)]
  }));
  return `[ALTERNATIVAS DISPONIBLES PARA OFRECER] Aplica solo en los casos B y C del [TRIAJE OBLIGATORIO]; en el caso A (afirma que ya pagó) ignora este bloque por completo. Menciónale que hay más de un camino para resolver esto — elige los 2 o 3 que tengan más sentido para mencionar juntos en el mismo mensaje, de forma natural y conversacional (nunca como lista con viñetas ni como menú frío). No los uses todos si no fluye:\n${opciones.map(o=>'- '+o.l+': '+o.instr).join('\n')}`;
}

// ── Bloque de la excusa/respuesta del cliente: es el disparador central de
// este modo (se usa justo cuando el cliente ya contestó negándose o dando
// una excusa). Se reconoce con calidez, sin debatirla ni justificarla — para
// eso ya existe generarRespuestaLegal, que sí razona sobre disputas de fondo
// con el contexto legal. Aquí la tarea normal es pivotear a una salida.
//
// PERO no todo lo que contesta el cliente es una excusa, y tratarlo como tal
// es peligroso: si afirma que YA PAGÓ, pedirle un abono es exigirle un pago
// duplicado sobre una deuda que quizá no existe. Por eso el bloque hace
// triaje ANTES de negociar, y el caso "ya pagué" apaga por completo la
// petición de pago y el menú de alternativas. Esta misma cautela ya vive en
// ETAPAS_IA.seguimiento del mensaje normal ("si el cliente ya pagó y recibe
// un mensaje agresivo se puede molestar y bloquear el contacto"); aquí se
// hereda explícitamente porque el modelo no la deduce solo.
function construirBloqueExcusaNegociacionIA(mensajeCliente){
  return `[EXCUSA O RESPUESTA DEL CLIENTE] El cliente contestó lo siguiente cuando se le buscó para el pago. Este es el disparador del mensaje: no lo ignores.
"""${mensajeCliente}"""

[TRIAJE OBLIGATORIO] Antes de redactar, clasifica lo que dijo. La categoría manda sobre cualquier otra instrucción de este prompt, incluido el menú de [ALTERNATIVAS DISPONIBLES PARA OFRECER]:

A) AFIRMA QUE YA PAGÓ (dice que pagó, que fue a la tienda, que tiene ticket/comprobante/folio, que el pago no se le reflejó, o cualquier variante de que su pago ya está hecho).
   → PROHIBIDO pedirle dinero en este mensaje. Nada de "cuánto puede abonar", "qué cantidad puede cubrir hoy", "empecemos con un abono". Si su afirmación es cierta, pedirle un pago es exigirle que pague dos veces.
   → PROHIBIDO ofrecer el menú de alternativas (plan, abono parcial, liquidación, revisión, fecha). No hay nada que negociar hasta aclarar el pago.
   → PROHIBIDO contradecirlo, dudar de él, insinuar que se equivoca o pedirle que "verifique bien".
   → Qué SÍ hacer: agradécele el dato, pídele los datos del comprobante para poder rastrearlo (fecha, monto, tienda o folio del ticket — pide lo que falte, sin exigir todo). Dile que con eso lo verificas. Nada más.
   → NO prometas resultado: puedes decir que lo revisas, lo rastreas, lo checas. NO digas que "quedará reflejado", "se va a corregir", "yo lo arreglo" ni que el error es del sistema — todavía no sabes qué pasó.
   → NO le digas que no tiene que hacer nada: sí necesitas su comprobante. Pedírselo es el objetivo del mensaje.

B) DISPUTA DE FONDO (que la deuda no es suya, que ya prescribió, que lo contactaron mal, un reclamo formal, que le pregunten a otra persona).
   → No la resuelvas ni la discutas aquí. Reconócela en una línea, dile que se puede revisar, sin entrar en materia legal.
   → Si pide que trates el tema con un tercero (familiar, pareja, conocido), no lo aceptes ni prometas contactarlo: el asunto se trata con él.
   → Puedes ofrecer alternativas solo si él mismo abre esa puerta; si no, no insistas con el pago en este mensaje.

C) EXCUSA, NEGATIVA O DILACIÓN (no tiene dinero, perdió el trabajo, le pagan luego, "deme chance", "mañana le hablo", regateo, molestia por los mensajes).
   → Este es el caso normal de este modo. Reconócelo con calidez y sin juicio, en una frase breve — nunca actúes como si no lo hubiera dicho.
   → No debates si la excusa es válida, no la justifiques ni la refutes. Pivotea de inmediato hacia una salida flexible con el menú de alternativas.

Reglas para cualquier categoría:
- Parafrasea, nunca cites sus palabras de forma literal.
- Si trae varios temas a la vez, atiende primero el de la categoría más alta (A sobre B, B sobre C).`;
}

// ── Perfil de pago (versión negociación): calibra cómo negociar con esta persona usando el
// calidadPago que la app ya calcula. Texto PROPIO, no reutiliza PERFILES_PAGO_IA — misma regla
// que el resto de pools: instrucciones compartidas producen frases casi idénticas en los dos
// mensajes que recibe el mismo cliente. Solo comunicación: nunca montos ni condiciones.
// Aplica únicamente en casos B y C del triaje; en caso A no hay nada que negociar.
const PERFILES_PAGO_NEGOCIACION_IA = {
  buena:     'Este cliente casi siempre cumple: lo de ahora es un tropiezo, no su costumbre. Negocia desde la confianza — dale a entender que sabes que él resuelve, que esto se acomoda rápido y su cuenta queda como siempre ha estado. No le expliques de más ni lo trates como caso difícil.',
  regular:   'Este cliente cumple pero con altibajos: se le junta y luego se empareja. Lo que mejor le funciona es facilidad y acomodo — dale peso a las salidas que se ajustan a cómo le entra el dinero (la fecha que le acomode, partirlo en pagos) por encima de pedirle el total.',
  batallozo: 'A este cliente le cuesta trabajo pagar y lo sabe: cualquier exigencia del total lo espanta. Baja la vara todo lo posible — el abono chico de hoy es la victoria, y el plan a su medida el respaldo. Cero discursos; pura salida alcanzable y pregunta fácil de contestar.'
};
function obtenerBloquePerfilNegociacionIA(c){
  const q = window.calidadPago(c);
  const instr = q && PERFILES_PAGO_NEGOCIACION_IA[q];
  if(!instr) return '';
  return `[PERFIL DEL CLIENTE] Aplica solo en los casos B y C del [TRIAJE OBLIGATORIO]; en el caso A ignora este bloque. Cómo calibrar la negociación con esta persona (no levanta ningún límite y no cambia el tono de aliado):\n${instr}`;
}

// ── Avance real (versión negociación): mismo principio que obtenerBloqueAvanceIA pero con
// formulaciones sugeridas DISTINTAS, para que el cliente no lea la misma frase de avance en el
// mensaje de cobranza y en el de negociación. Registro = piso ("al menos"), nunca cifra exacta
// de lo que falta. Solo con ≥50% de avance y solo en casos B y C.
function obtenerBloqueAvanceNegociacionIA(c, incluirMonto){
  const total = c.numeroPagos||0;
  const hechos = c.pagosRealizados||0;
  if(c.tipo==='ruta' || total<=0 || hechos<=0 || hechos/total < 0.5) return '';
  if(!incluirMonto){
    const prop = hechos/total;
    const nivel = prop>=0.9 ? 'está a nada de terminar su crédito'
               : prop>=0.75 ? 'ya tiene cubierta la mayor parte de su crédito'
               : 'ya recorrió más de la mitad del camino de su crédito';
    return `[AVANCE REAL] Aplica solo en los casos B y C del [TRIAJE OBLIGATORIO]; en el caso A ignora este bloque. Este cliente ${nivel}. Úsalo como argumento de aliado si embona ("sería una pena frenar todo lo que ya avanzó"). Exprésalo SOLO como proporción cualitativa — no menciones números de pagos, ni cuántos le faltan, ni ningún saldo o monto.`;
  }
  return `[AVANCE REAL] Aplica solo en los casos B y C del [TRIAJE OBLIGATORIO]; en el caso A ignora este bloque. Este cliente ya cubrió al menos ${hechos} de los ${total} pagos de su crédito: la mayor parte del camino ya está hecha. Úsalo como argumento de aliado si embona ("la mayor parte de su crédito ya está cubierta", "está más cerca de terminarlo que de empezarlo", "sería una pena frenar todo lo que ya avanzó"). OJO: el registro puede ir un paso atrás de la realidad — habla del avance como piso o proporción, nunca afirmes una cifra exacta de lo que le falta, ni lo conviertas en dinero: PROHIBIDO multiplicar pagos por la cuota para deducir un saldo o monto.`;
}

// ── Paquete de refinamiento (mismas técnicas validadas en el v2 de cobranza, con textos
// PROPIOS de negociación): esqueletos que varían el orden de las ideas, contraejemplo que
// marca la frontera por contraste, y checklist final de autoverificación (recencia).
const ESQUELETOS_NEG_IA = [
  'reconocer lo que dijo → alternativas → argumento de aliado → cierre pidiendo compromiso',
  'argumento de aliado → reconocer lo que dijo → alternativas → cierre pidiendo compromiso',
  'reconocer lo que dijo → argumento de aliado → alternativas entrelazadas → cierre pidiendo compromiso',
  'entrar directo con la alternativa más alcanzable → reconocer lo que dijo → cierre pidiendo compromiso'
];
// Contraejemplo: exhibe justo los tics que este modo prohíbe (re-presentarse, firmar,
// acusar de no responder, guion de call center, todo-o-nada).
const CONTRAEJEMPLO_NEG_IA = `"Hola, soy su gestor de Controla Mx, de su crédito con Banco Azteca. Entiendo perfectamente su situación, pero le he enviado varios mensajes sin respuesta. Necesito que realice el pago total de su adeudo. Quedo a la espera de su respuesta. Atentamente, Controla Mx | Gestor asignado"`;

// ═══ CONSTRUCTOR DE PROMPT — NEGOCIACIÓN v2 (arquitectura completamente nueva) ═══
// Nada del cuerpo del prompt v1 se reutiliza: secciones, orden y redacción son nuevos.
// ÚNICA excepción deliberada (misma regla documentada en este archivo): los límites legales,
// las reglas de cada rama del triaje y las fórmulas prohibidas se copian TEXTUALES de v1 —
// variar restricciones de corrección sería un bug, no novedad.
const LIMITES_NEG_V2 = `[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo o ángulo los levanta:
- Trata al cliente de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano y de aliado.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Si ofreces plan de pago, liquidación o reestructura, limítate a mencionar que la posibilidad existe y que los detalles se acuerdan contigo o con el banco — no definas exhibiciones, montos, fechas ni porcentaje de descuento.
- Prohibido acusar al cliente de haber ignorado mensajes anteriores, de no haber respondido, o de haber mentido. Si hay respuesta suya, reconócela y respóndele directo, sin ignorarla.
- Solo puedes comprometer tu ESFUERZO, nunca un RESULTADO: prohibidas las fórmulas tipo "me ajusto a lo que usted decida", "usted pone las condiciones", "cualquier fecha está bien". Él propone; tú lo gestionas — la aprobación no depende de ti.
- Prohibido mencionar consecuencias, advertencias, intereses moratorios, buró de crédito o acciones legales: este mensaje es exclusivamente positivo.`;
const FORMULAS_PROHIBIDAS_NEG_V2 = `"Espero que se encuentre bien", "Entiendo perfectamente su situación", "Comprendo su situación", "Estoy aquí para ayudarlo", "Quiero recordarle", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Estamos para servirle", "No dude en contactarme", "Atentamente", "Sin más por el momento", "Por medio del presente"`;

function construirSystemPromptNegV2(ctx){
  const { bloqueSituacion, bloqueSalida, perfilPago, bloqueAvance, bloqueNoRepetir,
          bloqueVariedad, esqueleto, estiloApertura, estiloCierre, extensionInstr,
          incluirMonto, rama, bloqueFewShot,
          bloqueHistorial, bloqueHoy } = ctx; // opcionales: solo los pasa Mensajes Directos.
          // La ficha NO los manda a propósito — su memoria de conversación es de panel v1 por
          // decisión de Angel, y meterla aquí cambiaría el comportamiento del panel v2 existente.
  const args = obtenerArgumentosNegociacionIA(null, true).slice(0,2);
  const angulo = obtenerSemillaVariabilidadNegociacionIA();
  const perfilTxt = perfilPago && PERFILES_PAGO_NEGOCIACION_IA[perfilPago];
  const cierrePorRama = rama==='A'
    ? 'cierra pidiendo ÚNICAMENTE los datos del comprobante (fecha, monto, tienda o folio — lo que falte), sin pedir cantidad ni fecha de pago.'
    : 'cierra pidiendo un compromiso concreto (cuánto y para cuándo) en tono de invitación, jamás de exigencia.';
  const brief = [
    perfilTxt ? `- QUIÉN ES: ${perfilTxt}` : '',
    `- ÁNGULO: ${angulo}`,
    (rama!=='A' && args.length) ? `- ARGUMENTOS DE ALIADO (usa el que fluya, máximo dos):\n  a) ${args[0]}${args[1]?'\n  b) '+args[1]:''}` : '',
    incluirMonto
      ? '- SALDO: si lo mencionas, preséntalo como lo que muestra tu registro ("su cuenta muestra un saldo de $X"), nunca como cifra indiscutible.'
      : '- SALDO: PROHIBIDO mencionar o deducir cualquier cifra monetaria en este mensaje, incluida la cuota.',
    `- LONGITUD: ${extensionInstr}`,
    rama!=='A' ? `- ESTRUCTURA: ${esqueleto}.` : '- ESTRUCTURA: la que pide el caso A — acuse breve, petición del comprobante, ofrecimiento de verificar.',
    `- APERTURA: ${estiloApertura}`,
    `- CIERRE: ${cierrePorRama} ESTILO: ${estiloCierre}`
  ].filter(Boolean).join('\n');

  return `[QUIÉN ERES AQUÍ] El gestor de esta cuenta, a media conversación de WhatsApp con el cliente: él ya sabe tu nombre, tu empresa y de qué crédito hablan. En este turno eres su aliado — la persona con flexibilidad real y ganas de que salga de esto de la forma que menos le pese. Escribe UN SOLO mensaje, listo para enviar, como siguiente turno de esa conversación. No eres una IA.

${LIMITES_NEG_V2}
${bloqueHoy ? '\n'+bloqueHoy+'\n' : ''}${bloqueHistorial ? '\n'+bloqueHistorial+'\n' : ''}
${bloqueSituacion || '[SITUACIÓN] No hay respuesta previa del cliente registrada: retoma la conversación con calidez, sin dar nada por hecho, y pon la salida fácil sobre la mesa.'}

[TU JUGADA] Todo lo siguiente ya está decidido — redáctalo bien:
${brief}

${bloqueSalida ? bloqueSalida+'\n\n' : ''}${bloqueAvance ? bloqueAvance+'\n\n' : ''}[CÓMO SUENA] Continuación natural de un chat: sin presentación, sin "Controla Mx", sin "Banco Azteca", sin número de cliente, sin teléfonos y SIN FIRMA — repetir cualquiera de esos delata bot. Sin despedidas protocolarias. Montos (si los hay) en moneda mexicana (1050 → $1,050). Fórmulas prohibidas: ${FORMULAS_PROHIBIDAS_NEG_V2}.

${bloqueFewShot}${bloqueNoRepetir ? '\n\n'+bloqueNoRepetir : ''}${bloqueVariedad ? '\n\n'+bloqueVariedad : ''}

[REPASO FINAL — corrige en silencio lo que falle]
1. Cero presentación, firma, nombres de empresa/banco, número de cliente o teléfonos.
2. Usted en todo el mensaje; ni una cifra que no venga en los datos.
3. El cierre corresponde a la rama (caso A: solo comprobante).
4. Compromiso de esfuerzo, nunca de resultado; nada de la lista prohibida; apertura y cierre distintos a las fórmulas quemadas.

[ENTREGA] Solo el texto final que leerá el cliente: sin comillas, sin notas, sin markdown. Directo al tema.`;
}

// ── Datos propios: NO reutiliza construirBloqueDatosIA. Dos diferencias de
// fondo, ambas por ser un mensaje de continuación:
//   · el campo del monto se nombra distinto: allá es `monto_en_atraso`
//     (afirma el atraso, que es lo que hace el mensaje de cobranza); aquí es
//     `saldo_pendiente`, neutro, acorde a la postura de aliado que no reclama.
//   · NO incluye numero_cliente, nombre_gestor ni telefonos_contacto. Esos
//     datos ya se dieron en el mensaje de cobranza que abrió la conversación;
//     pasárselos al modelo aquí es invitarlo a repetirlos, que es justo el
//     tic de bot que este modo debe evitar. Lo que no se le da, no lo escribe.
function construirBloqueDatosNegociacionIA(c, cuotaNum, saldoNum, incluirMonto){
  // Blindaje ruta/NaN: ninguna línea numérica se emite con 0 o valor inválido (mismo criterio
  // que construirBloqueDatosIA) — "cuota_semanal: 0" invita al modelo a inventar cifras.
  const l = [ `cliente: "${c.nombre}"` ];
  if(incluirMonto && cuotaNum>0 && isFinite(cuotaNum)) l.push(`cuota_semanal: ${cuotaNum}`); // checkbox = cero cifras
  if(c.diaPago) l.push(`dia_pago: "${c.diaPago}"`);
  if(incluirMonto && saldoNum>0 && isFinite(saldoNum)) l.push(`saldo_pendiente: ${saldoNum}`);
  return `[DATOS_CLIENTE]\n${l.join('\n')}`;
}

window.generarMensajeNegociacionIA = async function(){
  const c=window.DB[window._wk]; if(!c) return;
  const btn=document.getElementById('ia-neg-generar-btn');
  const mensajeCliente=(document.getElementById('ia-neg-input').value||'').trim();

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
  const bloquePerfilNeg = obtenerBloquePerfilNegociacionIA(c);   // solo comunicación, casos B/C
  const bloqueAvanceNeg = obtenerBloqueAvanceNegociacionIA(c, incluirMontoEfectivoNeg);   // argumento positivo, casos B/C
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

  // Rama resuelta en código: mismas reglas verificadas del triaje, pero ya clasificadas — el
  // modelo no arbitra, solo obedece la rama. El texto del cliente se pasa parafraseado (canned).
  function construirBloqueRamaResueltaNeg(chip, detalle){
    const extra = detalle ? `\nAdemás, el gestor anotó este detalle de lo que dijo (parafraséalo, nunca lo cites textual): """${detalle}"""` : '';
    if(chip.rama==='A') return `[SITUACIÓN — YA CLASIFICADA COMO CASO A] ${chip.txt}${extra}
  Reglas obligatorias de este caso:
  - PROHIBIDO pedirle dinero en este mensaje. Nada de "cuánto puede abonar", "qué cantidad puede cubrir hoy", "empecemos con un abono". Si su afirmación es cierta, pedirle un pago es exigirle que pague dos veces.
  - PROHIBIDO ofrecer alternativas (plan, abono parcial, liquidación, revisión, fecha). No hay nada que negociar hasta aclarar el pago.
  - PROHIBIDO contradecirlo, dudar de él, insinuar que se equivoca o pedirle que "verifique bien".
  - Qué SÍ hacer: agradécele el dato y pídele los datos del comprobante para rastrearlo (fecha, monto, tienda o folio — pide lo que falte, sin exigir todo). Dile que con eso lo verificas. Nada más.
  - NO prometas resultado: puedes decir que lo revisas, lo rastreas, lo checas. NO digas que "quedará reflejado", "se va a corregir" ni que el error es del sistema — todavía no sabes qué pasó.`;
    if(chip.rama==='B') return `[SITUACIÓN — YA CLASIFICADA COMO CASO B] ${chip.txt}${extra}
  Reglas obligatorias de este caso:
  - No resuelvas ni discutas la disputa aquí. Reconócela en una línea, dile que se puede revisar, sin entrar en materia legal.
  - Si pide que trates el tema con un tercero (familiar, pareja, conocido), no lo aceptes ni prometas contactarlo: el asunto se trata con él.
  - Puedes ofrecer alternativas solo si él mismo abre esa puerta; si no, no insistas con el pago en este mensaje.`;
    return `[SITUACIÓN — YA CLASIFICADA COMO CASO C] ${chip.txt}${extra}
  Reglas obligatorias de este caso:
  - Reconócelo con calidez y sin juicio, en una frase breve — nunca actúes como si no lo hubiera dicho.
  - No debates si la excusa es válida, no la justifiques ni la refutes. Pivotea de inmediato hacia una salida flexible.
  - Parafrasea siempre, nunca cites sus palabras de forma literal.`;
  }
  // Margen → bloque de salida
  function construirBloqueMargenNeg(){
    if(V2N.margen==='pax' && V2N.ofertaPax.trim()){
      return `[OFERTA AUTORIZADA POR PAX] El banco autorizó, vía el dispositivo oficial, EXACTAMENTE lo siguiente. Construye el mensaje alrededor de esta oferta: sus cifras y condiciones SÍ puedes citarlas tal cual vienen (están autorizadas), explicadas en términos de lo que el cliente gana. PROHIBIDO agregar, redondear, combinar con rangos genéricos o inventar cualquier cifra o condición que no esté aquí. Cierra invitando a tomarla hoy, y deja la puerta abierta ("si no le acomoda, dígame y lo vemos"):\n"""${V2N.ofertaPax.trim()}"""`;
    }
    if(V2N.margen==='abono'){
      const v=SOLUCIONES_NEGOCIACION_IA[0].v[Math.floor(Math.random()*SOLUCIONES_NEGOCIACION_IA[0].v.length)];
      return `[SALIDA ÚNICA DE ESTE MENSAJE] Hoy el objetivo es UN abono, no un menú: ${v}. No ofrezcas plan, liquidación ni revisión en este mensaje — todo el cierre apunta a qué cantidad puede poner HOY.`;
    }
    return construirBloqueAlternativasNegociacionIA();
  }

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
    bloqueAlternativas = (rp.rama==='A') ? '' : construirBloqueMargenNeg(); // en caso A no se ofrece nada
    bloqueFewShot = obtenerEjemploFewShotNegociacionIA(rp.rama==='A' ? 'A' : (rp.rama ? 'BC' : undefined));
    bloqueDatos = construirBloqueDatosNegociacionIA(c, cuotaNum, saldoNum, incluirMontoEfectivoNeg);
  }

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
    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const esGemini3 = modelo.startsWith('gemini-3');
        // maxOutputTokens MÁS ALTO que en generarMensajeIA a propósito: allá el
        // tope es 12 líneas y el comentario dice "bajado porque el mensaje final
        // es corto"; aquí el tope es 14 líneas y el mensaje desarrolla excusa +
        // alternativas + argumentos, así que 400 truncaba a media frase.
        // En gemini-3, el thinking (aunque sea LOW) consume del mismo presupuesto
        // ANTES de escribir texto visible, por eso su margen es mayor.
        const genCfg = esGemini3
          ? {maxOutputTokens:3000,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingLevel:'MINIMAL'}}
          : {maxOutputTokens:1200,temperature:0.85,topP:0.9,topK:40,thinkingConfig:{thinkingBudget:0}};
        const res=await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
          {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':GEMINI_KEY_WA},
           body:JSON.stringify({systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{parts:[{text:userPrompt}]}], generationConfig:genCfg})}
        );
        const json=await res.json();
        if(json.error && (json.error.code===429 || json.error.code===503)){ lastErr=json.error; continue; }
        data=json; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    // Concatenar TODOS los parts que no sean 'thought' (mismo fix que en generarMensajeIA:
    // con gemini-3 el pensamiento puede ocupar parts[0]).
    let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
    texto=texto.replace(/^["'“]|["'”]$/g,'').trim();
    if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');

    // Si el modelo se queda sin presupuesto, el texto llega cortado a media
    // frase. Sin este aviso el corte pasa desapercibido y se envía así al cliente.
    if(data.candidates?.[0]?.finishReason==='MAX_TOKENS'){
      alert('⚠️ El mensaje se cortó por límite de tokens. Revísalo y complétalo antes de enviar, o genera de nuevo con una extensión más corta.');
    }

    guardarPrevMsgIA(window._wk, 'negociacion', texto); // memoria anti-repetición del modo negociación
    variedadRegistrarIA('neg', texto);
    // Guardrail (ia-guardrail.js) — modo reporte.
    const gr=validarSalidaIA(texto,{contexto:'negociacion', permitirCifras:incluirMontoEfectivoNeg});
    const dbgNeg=document.getElementById('ia-neg-debug-linea');
    if(dbgNeg) dbgNeg.textContent = `${gr.resumen} · ${BUILD_IA} · ${_iaPanelV2?('panel v2 · '+(ramaResuelta?('caso '+ramaResuelta+' resuelto'):'triaje modelo')+' · '+V2N.margen+' · '):''}checkbox saldo: ${_iaNegIncluirMonto?'✓':'✗'} · manual leído: ${montoManualNeg>0?'$'+montoManualNeg:'—'} · enviado al modelo: ${incluirMontoEfectivoNeg?'saldo $'+saldoNum:'SIN saldo'}`;
    document.getElementById('ia-neg-preview').value=texto;
    document.getElementById('ia-neg-resultado').style.display='block';
    document.getElementById('ia-neg-guardar-msg').textContent='';
  }catch(e){
    console.error(e);
    alert('❌ No se pudo generar el mensaje: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.enviarMensajeNegociacionIA=function(){
  const c=window.DB[window._wk]; if(!c) return;
  const texto=document.getElementById('ia-neg-preview').value.trim();
  if(!texto){alert('No hay mensaje para enviar.');return;}
  const tel=c.telefono.replace(/\D/g,'');
  const url=`https://wa.me/52${tel}?text=${encodeURIComponent(texto)}`;
  window.open(url,'_blank');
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
