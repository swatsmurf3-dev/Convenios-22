// ═══════════════════════════════════════════════════════════════
// ia-mensajes.js — Generador de mensaje de cobranza (WhatsApp), panel v1 y v2
// window.generarMensajeIA / window.generarMensajeIAv2
// window.enviarMensajeIA / window.guardarMensajeIA
// ES module. DB/_wk/calidadPago/db/ref/push vienen del script principal (inline, no
// importable como módulo) vía puente window.X — ver bloque final de este archivo y los
// puntos de puente en index.html. El resto de dependencias sí son import/export ESM reales.
// ═══════════════════════════════════════════════════════════════

import { renderPanelChips, aplicarPanelUI, _iaPanelV2 } from './ia-shared.js';
import { resetPanelNegociacionIA } from './ia-negociacion.js';
import { validarSalidaIA } from './ia-guardrail.js';

// La key real de Gemini YA NO vive aquí — antes viajaba en texto plano dentro
// de este archivo, extraíble por cualquiera que abriera el código fuente o
// descompilara el APK. Ahora vive SOLO como variable de entorno en Netlify
// (Site settings → Environment variables → GEMINI_API_KEY), y este es el
// único punto que cualquier módulo IA debe tocar para llamar a Gemini: en vez
// de golpear generativelanguage.googleapis.com directo con la key en el
// header, todos los generadores golpean esta URL propia, que reenvía la
// petición con la key ya puesta del lado del servidor. Ver
// netlify/functions/gemini-proxy.js para el código de ese reenvío — es un
// tubo, no decide nada de negocio.
//
// ⚠️ Si cambias de sitio Netlify, este es el ÚNICO valor que hay que
// actualizar en todo el proyecto — mismo patrón de "una sola fuente de
// verdad" que ya tenía GEMINI_KEY_WA.
const GEMINI_PROXY_URL = 'https://jade-toffee-d2238c.netlify.app/.netlify/functions/gemini-proxy';
// Etapa de seguimiento: define cuánta certeza tiene el cobrador sobre si el cliente ya pagó,
// lo cual determina si el mensaje puede afirmar el impago o debe sonar a pregunta/recordatorio.
const ETAPAS_IA = [
  {
    v:'visita',
    l:'📍 Visita hoy',
    montoDefault:true,
    instr:`Hoy el gestor visitó o tiene programada visita a este cliente en su ruta, por lo que SABE CON CERTEZA que el cliente sigue en atraso (no ha pagado).
- Tono firme y afirmativo: puede afirmar directamente que continúa el atraso.
- Debe indicar que, de no resolverse hoy, se realizará (o ya se realizó) visita a su domicilio.
- NO menciones contactar o visitar referencias, familiares, compañeros de trabajo o su empleo — el contrato no autoriza ni respalda gestionar el cobro con terceros ajenos al crédito.
- Pide una respuesta inmediata para resolver el día de hoy.
- NO uses condicionales tipo "si no ha pagado" — aquí se afirma directamente el atraso.`
  },
  {
    v:'seguimiento',
    l:'🔁 Seguimiento',
    montoDefault:false,
    instr:`Ya pasó al menos un día desde el último contacto y el gestor NO SABE si el cliente ya pagó o sigue en atraso (no hubo visita física que lo confirme hoy).
- Todo el mensaje debe ir en forma de pregunta o condicional, nunca afirmando que no ha pagado.
- Usa frases tipo "necesito confirmar si ya realizó su pago" o "indíqueme si puedo localizarle hoy para tomar el pago" (nunca "voy a pasar", siempre "puedo pasar" o equivalente en condicional).
- Objetivo: sonar a que se le está dando seguimiento u ofreciendo apoyo, NUNCA a una acusación o reclamo — si el cliente ya pagó y recibe un mensaje agresivo se puede molestar y bloquear el contacto.`
  },
  {
    v:'ultima',
    l:'⏰ Última advertencia',
    montoDefault:false,
    instr:`Han pasado varios días sin respuesta del cliente y sin confirmación de pago. Es el último mensaje antes de que el caso avance a la siguiente etapa de gestión.
- Sigue sin afirmar directamente que no ha pagado (el gestor tampoco lo sabe con certeza) — en vez de eso, constata un hecho verificable como "la cuenta continúa sin regularización".
- Aumenta la urgencia apoyándote ÚNICAMENTE en las consecuencias listadas en [CONSECUENCIAS PERMITIDAS] (nunca inventes montos, cifras ni plazos que no se te dieron).
- NO uses frases de urgencia sin sustento verificable como "es el último momento del día" o "última oportunidad" — en vez de eso, ancla la urgencia al avance real del caso a la siguiente etapa de gestión.
- Pide una indicación inmediata de si realizará el pago hoy.`
  }
];
let _iaEtapa = 'visita';
let _iaIncluirMonto = true;
const ETAPAS_IA_LABEL = Object.fromEntries(ETAPAS_IA.map(e=>[e.v, e.l]));
ETAPAS_IA_LABEL.negociacion = '🤝 Negociación'; // etiqueta para plantillas guardadas del modo negociación (no agrega chip al selector de ETAPAS_IA)
// Compatibilidad con plantillas guardadas antes de este cambio, que usaban "tono" en vez de "etapa"
const TONOS_IA_LABEL_LEGACY = {formal:'📄 Formal', cercano:'😊 Cercano', firme:'⚠️ Firme', empatico:'🤝 Empático'};
const EXTENSIONES_IA = [
  {v:'corto',     l:'✂️ Corto',     instr:'2 a 3 líneas, solo lo esencial'},
  {v:'normal',    l:'📄 Normal',    instr:'4 a 6 líneas'},
  {v:'detallado', l:'📚 Detallado', instr:'8 a 12 líneas, con espacio para explicar el contexto y las opciones de pago'}
];
let _iaExtension = 'normal';
const TONOS_IA = [
  {v:'formal',   l:'📄 Formal',   instr:'Formal y profesional: lenguaje correcto, distancia respetuosa, sin coloquialismos.'},
  {v:'cercano',  l:'😊 Cercano',  instr:'Cercano y amable: trato cálido y cordial, como un gestor que busca mantener buena relación con el cliente.'},
  {v:'firme',    l:'⚠️ Firme',    instr:'Firme y directo: sin rodeos, transmite seriedad y urgencia, pero sin faltar el respeto.'},
  {v:'empatico', l:'🤝 Empático', instr:'Empático: reconoce que puede haber dificultades del cliente, ofrece entendimiento antes de pedir la acción.'}
];
let _iaTono = 'formal';
const TONOS_IA_LABEL = Object.fromEntries(TONOS_IA.map(t=>[t.v, t.l]));
const SOLUCIONES_IA = [
  {v:'auto',        l:'🤖 Automático',    instr:''},
  {v:'abono',       l:'💵 Abono parcial', instr:'Ofrece que el cliente abone la cantidad que tenga disponible hoy, sin exigir el total, para generar un pago y no perder el avance. No condiciones el abono a un monto mínimo.'},
  {v:'plan',        l:'📅 Plan de pago',  instr:'Ofrece SOLO la posibilidad de dividir el atraso en un plan de pago — no menciones número de exhibiciones, montos ni fechas. Indica que los detalles se acuerdan directamente contigo o con el banco.'},
  {v:'liquidacion', l:'✅ Liquidación',    instr:'Ofrece la posibilidad de liquidar el total del adeudo y menciona que puedes consultar si aplica algún descuento por cierre de cuenta — nunca confirmes un porcentaje ni monto de descuento, solo que lo puedes revisar.'},
  {v:'reestructura',l:'🔄 Reestructura',  instr:'Menciona que existe la opción de escalar el caso para revisar un ajuste en las condiciones del crédito — no sugieras ni prometas cuáles serían esas nuevas condiciones, solo que puedes gestionar la revisión.'}
];
let _iaSolucion = 'auto';
const PERSREF = window.ref(window.db,'plantillasMensajes/personalizadas');

function renderEtapaChips(){
  const cont = document.getElementById('ia-tono-chips');
  if(!cont) return;
  cont.innerHTML = ETAPAS_IA.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_iaEtapa?' active':''}" onclick="window.setEtapaIA('${t.v}')">${t.l}</button>`
  ).join('');
  renderMontoCheck();
}
window.setEtapaIA = function(v){
  if(v===_iaEtapa) return; // tap en el chip ya activo NO debe resetear el checkbox de monto en silencio
  _iaEtapa = v;
  const et = ETAPAS_IA.find(e=>e.v===v);
  _iaIncluirMonto = et ? et.montoDefault : true;
  renderEtapaChips();
};
function renderMontoCheck(){
  const cont = document.getElementById('ia-monto-check');
  if(!cont) return;
  cont.innerHTML = `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--ink2);cursor:pointer;user-select:none">
    <input type="checkbox" id="ia-monto-checkbox" ${_iaIncluirMonto?'checked':''} onchange="window.setIncluirMontoIA(this.checked)" style="width:15px;height:15px;accent-color:#ff5a1f;cursor:pointer">
    Incluir cifras en el mensaje ($ atraso y cuota)
  </label>`;
}
window.setIncluirMontoIA = function(checked){ _iaIncluirMonto = checked; };
renderEtapaChips();

function renderTonoChips(){
  const cont = document.getElementById('ia-estilo-chips');
  if(!cont) return;
  cont.innerHTML = TONOS_IA.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_iaTono?' active':''}" onclick="window.setTonoIA('${t.v}')">${t.l}</button>`
  ).join('');
}
window.setTonoIA = function(v){ _iaTono = v; renderTonoChips(); };
renderTonoChips();

function renderExtensionChips(){
  const cont = document.getElementById('ia-extension-chips');
  if(!cont) return;
  cont.innerHTML = EXTENSIONES_IA.map(e=>
    `<button type="button" class="ia-tono-chip${e.v===_iaExtension?' active':''}" onclick="window.setExtensionIA('${e.v}')">${e.l}</button>`
  ).join('');
}
window.setExtensionIA = function(v){
  _iaExtension = v;
  const li=document.getElementById('ia-lineas-custom'); if(li) li.value='';
  renderExtensionChips();
};
renderExtensionChips();

function renderSolucionChips(){
  const cont = document.getElementById('ia-solucion-chips');
  if(!cont) return;
  cont.innerHTML = SOLUCIONES_IA.map(s=>
    `<button type="button" class="ia-tono-chip${s.v===_iaSolucion?' active':''}" onclick="window.setSolucionIA('${s.v}')">${s.l}</button>`
  ).join('');
}
window.setSolucionIA = function(v){ _iaSolucion = v; renderSolucionChips(); };
renderSolucionChips();

function resetPanelIA(){
  const tel=document.getElementById('ia-telefono'); if(tel) tel.value='';
  const li=document.getElementById('ia-lineas-custom'); if(li) li.value='';
  const mm=document.getElementById('ia-monto-manual'); if(mm) mm.value='';
  const am=document.getElementById('ia-atraso-manual'); if(am) am.value='';
  const res=document.getElementById('ia-resultado'); if(res) res.style.display='none';
  const prev=document.getElementById('ia-preview'); if(prev) prev.value='';
  const msg=document.getElementById('ia-guardar-msg'); if(msg) msg.textContent='';
  _iaEtapa='visita'; _iaIncluirMonto=true; renderEtapaChips();
  _iaTono='formal'; renderTonoChips();
  _iaExtension='normal'; renderExtensionChips();
  _iaSolucion='auto'; renderSolucionChips();
  V2={...V2_DEF}; resetPanelNegociacionIA(); renderPanelChips(); aplicarPanelUI(); // Panel v2: estados limpios por cliente (V2D de MD persiste: no es por cliente)
  // Modo negociación (panel separado)
  const resNeg=document.getElementById('ia-neg-resultado'); if(resNeg) resNeg.style.display='none';
  const prevNeg=document.getElementById('ia-neg-preview'); if(prevNeg) prevNeg.value='';
  const msgNeg=document.getElementById('ia-neg-guardar-msg'); if(msgNeg) msgNeg.textContent='';
  const inputNeg=document.getElementById('ia-neg-input'); if(inputNeg) inputNeg.value='';
  renderHistorialNegInfo();
}

// ── Inyector de variabilidad: rompe la monotonía del LLM eligiendo un ángulo al azar por mensaje.
// El ángulo define SOBRE QUÉ se apoya el mensaje para persuadir. Las demás dimensiones ya están
// ocupadas: registro/calidez → [TONO]; longitud y estructura → extensionInstr; apertura →
// [PRESENTACIÓN] y la etapa; qué opción de pago ofrecer → [ALTERNATIVA A OFRECER].
//
// Cada ángulo declara en qué etapas es coherente, porque no todos valen en todas:
//   · 'seguimiento' NO SABE si el cliente ya pagó: cualquier ángulo que dé el atraso por hecho
//     ("el tiempo corre", "resolverlo hoy") lo convierte en acusación, que es justo lo que su
//     instrucción prohíbe.
//   · 'ultima' debe aumentar la urgencia apoyándose en las consecuencias permitidas: un ángulo
//     de acompañamiento la contradice y sale un mensaje pasivo-agresivo
//     ("estoy para apoyarlo, pero se le puede exigir el saldo insoluto").
// Un ángulo permitido en una etapa debe funcionar con CUALQUIER tono de TONOS_IA.
const ANGULOS_IA = [
  // Universales: no dan por hecho el atraso ni el registro.
  {etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en el dato concreto de su crédito (su cuota, su día de pago).'},
  {etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en el beneficio de quedar al corriente y dejar el pendiente atrás.'},
  {etapas:['visita','seguimiento','ultima'], txt:'Apóyate sobre todo en facilitarle el paso: que responderte le tome un segundo.'},
  // Visita y última: aquí sí hay un pendiente constatado, se puede empujar a resolver hoy.
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en lo fácil que es resolverlo hoy mismo.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en pedir una respuesta concreta: cuánto y cuándo.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en que el tiempo corre y conviene no dejarlo pasar más.'},
  {etapas:['visita','ultima'], txt:'Apóyate sobre todo en la claridad: que quede clarísimo qué sigue después de este mensaje.'},
  // Solo seguimiento: registro de apoyo y sin dar el impago por hecho.
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en que estás disponible para acompañarlo en la solución.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en ofrecerle alternativas por si le quedó pendiente.'},
  {etapas:['seguimiento'], txt:'Apóyate sobre todo en confirmar cómo va, sin dar nada por hecho.'}
];
function obtenerSemillaVariabilidadIA(etapaValor){
  const permitidos = ANGULOS_IA.filter(a=>a.etapas.includes(etapaValor));
  const pool = permitidos.length ? permitidos : ANGULOS_IA.filter(a=>a.etapas.length===3);
  return pool[Math.floor(Math.random()*pool.length)].txt;
}

// ── Few-shot: patrones de referencia por etapa, calcados de las reglas reales de ETAPAS_IA ──
// (nunca copiar/pegar ejemplos genéricos aquí — deben respetar las mismas restricciones legales
// que etapaObj.instr, o el modelo puede clonar un patrón que viole esas reglas)
//
// Se rotan 3 variantes por etapa porque el few-shot funciona clonando el patrón: con un solo
// ejemplo, el modelo copia su fórmula de saludo y anula la instrucción de [VARIACIÓN]. Las
// variantes deben diferir en apertura y orden de ideas, no solo en sinónimos.
// Ninguna variante cita un monto: el monto es opcional (_iaIncluirMonto) y un ejemplo que lo
// muestre empujaría al modelo a inventar uno en las etapas que no lo reciben.
const EJEMPLOS_FEWSHOT_IA = {
  visita: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx, llevo su cuenta con Banco Azteca ([número de cliente]). Hoy paso a su domicilio por el atraso de su crédito. Si prefiere adelantarlo, dígame qué cantidad alcanza a cubrir hoy. Controla Mx | Gestor asignado"`,
    `"Buen día [Nombre]. Le escribe [Gestor], gestor asignado a su crédito Banco Azteca ([número de cliente]). Su pago continúa pendiente y hoy tengo su domicilio en ruta. ¿Lo vemos en la visita o prefiere abonar algo antes? Controla Mx | Gestor asignado"`,
    `"[Nombre], buen día. Soy [Gestor] y traigo su cuenta de Banco Azteca en Controla Mx ([número de cliente]). Su crédito sigue con atraso y hoy toca visita a su domicilio. Indíqueme con qué cantidad puede responder hoy y lo dejamos resuelto. Controla Mx | Gestor asignado"`
  ],
  seguimiento: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]). Necesito confirmar si ya realizó su pago de esta semana. Si aún no, dígame y vemos qué alternativa le acomoda. Controla Mx | Gestor asignado"`,
    `"[Nombre], buen día. Le escribe [Gestor] de Controla Mx por su crédito Banco Azteca ([número de cliente]). ¿Logró cubrir su pago o le quedó pendiente? Si le puedo pasar hoy a recogerlo, indíqueme a qué hora. Controla Mx | Gestor asignado"`,
    `"Buen día [Nombre]. Soy [Gestor], llevo su cuenta de Banco Azteca en Controla Mx ([número de cliente]). Le escribo para saber cómo va con su pago; si necesita apoyo para regularizarlo, con gusto lo revisamos. Quedo pendiente. Controla Mx | Gestor asignado"`
  ],
  noestaba: [
    `"Sr./Sra. [Nombre], buen día. Soy [Gestor] de Controla Mx, gestor de su cuenta con Banco Azteca ([número de cliente]). Pasé hoy a su domicilio y no lo alcancé. Para no dejarlo pendiente, dígame a qué hora lo encuentro o si prefiere adelantar algo desde donde está. Controla Mx | Gestor asignado"`,
    `"Buen día [Nombre]. Le escribe [Gestor], de Controla Mx, por su crédito Banco Azteca ([número de cliente]). Acudí a su domicilio hace un momento y no me fue posible localizarlo. ¿Me indica cuándo puedo regresar hoy, o lo resolvemos por aquí de una vez? Controla Mx | Gestor asignado"`,
    `"[Nombre], soy [Gestor] de Controla Mx ([número de cliente], Banco Azteca). Estuve en su domicilio y no lo encontré; su cuenta sigue pendiente y prefiero verlo con usted directamente. Dígame a qué hora le caigo bien o qué cantidad alcanza a mover hoy. Controla Mx | Gestor asignado"`
  ],
  promesa: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx, de su cuenta con Banco Azteca ([número de cliente]). Habíamos quedado en su pago y en mi registro aún no se refleja. Si ya lo realizó, compárteme el comprobante y lo verifico de inmediato; si se le complicó, dígame qué cantidad alcanza a cubrir hoy. Controla Mx | Gestor asignado"`,
    `"[Nombre], buen día. Le escribe [Gestor], de Controla Mx ([número de cliente], Banco Azteca). El pago que acordamos no me aparece registrado todavía. ¿Ya lo hizo? Mándeme la foto del ticket y lo checo. Si aún no, dígame hoy mismo cómo lo resolvemos. Controla Mx | Gestor asignado"`,
    `"Buen día [Nombre]. Soy [Gestor] de Controla Mx, gestor de su crédito Banco Azteca ([número de cliente]). Seguimos con el acuerdo pendiente de reflejarse. Si hubo comprobante, páseme la fecha y el folio; si no se pudo, no pasa nada: indíqueme qué cantidad sí puede hoy y seguimos. Controla Mx | Gestor asignado"`
  ],
  ultima: [
    `"Hola [Nombre], soy [Gestor] de Controla Mx ([número de cliente], Banco Azteca). Su cuenta continúa sin regularizarse y los intereses moratorios siguen acumulándose. Necesito su respuesta hoy, antes de que el caso avance a la siguiente etapa de gestión. Controla Mx | Gestor asignado"`,
    `"[Nombre], le escribe [Gestor], gestor asignado a su crédito con Banco Azteca ([número de cliente]). No he tenido respuesta suya y su cuenta sigue sin regularización. Antes de que esto pase a la siguiente etapa, dígame hoy mismo si realizará su pago. Controla Mx | Gestor asignado"`,
    `"Buen día [Nombre]. Soy [Gestor] de Controla Mx, sobre su cuenta Banco Azteca ([número de cliente]). Su crédito permanece sin regularizar; de seguir así, el Banco puede declarar el vencimiento anticipado y exigir el saldo completo. Indíqueme hoy si va a realizar el pago. Controla Mx | Gestor asignado"`
  ]
};
function obtenerEjemploFewShotIA(etapaValor){
  const variantes = EJEMPLOS_FEWSHOT_IA[etapaValor] || EJEMPLOS_FEWSHOT_IA.seguimiento;
  const ejemplo = variantes[Math.floor(Math.random()*variantes.length)];
  return `[PATRÓN DE REFERENCIA] Una de varias formas válidas de resolver esta etapa. Tómalo solo como muestra del registro y del tipo de cierre — no copies su saludo, su orden de ideas ni su longitud (la longitud la manda la INSTRUCCIÓN DE REDACCIÓN). Tu mensaje debe sonar distinto a este:\n${ejemplo}`;
}

// ── Consecuencias que el mensaje puede mencionar. Lista cerrada: definir lo permitido en positivo
// evita el "rebote irónico" de enumerar lo prohibido. Solo hechos con respaldo verificado —
// 'vencimiento anticipado' está corroborado en el manual del gestor; cualquier otra consecuencia
// del contrato queda fuera hasta verificarse contra el documento firmado.
function obtenerConsecuenciasIA(etapaValor){
  const base = [
    'los intereses moratorios que se acumulan sobre el saldo vencido (sin calcular ni dar cifra alguna)',
    'el reporte a buró de crédito mediante Sociedades de Información Crediticia',
    'la posibilidad de acciones legales'
  ];
  if(etapaValor==='ultima') base.push('la facultad del Banco de declarar el vencimiento anticipado del crédito y exigir el saldo insoluto');
  return `[CONSECUENCIAS PERMITIDAS] Si el mensaje necesita advertir algo, usa ÚNICAMENTE una o varias de estas:\n${base.map(x=>'- '+x).join('\n')}\nCualquier otra consecuencia queda fuera del mensaje.`;
}

// ── Argumentos de convencimiento (el lado positivo). Tomados de "5 Puntos Básicos del Crédito"
// del manual del gestor, que el propio manual define como argumentos educativos para usar durante
// la conversación de cobranza. Van SEPARADOS de [CONSECUENCIAS PERMITIDAS] a propósito:
//   · consecuencias = lista cerrada de lo que se puede ADVERTIR (materia legal, art. 284 Bis).
//     No crece sin verificación contra el contrato.
//   · argumentos    = por qué al cliente le CONVIENE pagar. Sin riesgo legal, y es aquí donde
//     se puede ampliar y variar para persuadir más.
// No se incluye la mitad negativa del 5º punto del manual ("el bien NO es tuyo / puede estar
// sujeto a recuperación"): eso es advertencia de ejecución de la prenda, y para decirla haría
// falta (a) saber qué bien financió el crédito — la app no guarda ese dato — y (b) que el cliente
// haya sacado el tema primero. Sí se incluye la mitad positiva, que es como el manual titula el
// punto ("El bien es tuyo hasta que finalices tu último pago") y que funciona sin nombrar el
// producto. La guarda del cierre impide que el modelo la voltee a amenaza.
function obtenerArgumentosIA(cuantos, perfil, solucionV, soloLista){
  // perfil ('buena'|'regular'|'batallozo'|null) y solucionV (valor de SOLUCIONES_IA) convierten
  // la ruleta en criterio: en vez de listar los 5 grupos siempre, se listan solo los que embonan
  // con esta persona y con la oferta elegida. Dos filtros:
  //   · solución: si la alternativa es liquidación o plan de pago, el grupo 1 (abono parcial)
  //     se excluye — "abone lo que tenga hoy" contradice "liquide el total" / "dividamos el
  //     atraso en plan" y produce mensajes incoherentes.
  //   · perfil: cada perfil tiene un orden de preferencia y se toman máximo 3 grupos.
  //     Batallozo excluye el historial crediticio como eje (suena a sermón para quien batalla).
  // Sin perfil ni solución (llamada legacy) el comportamiento es el original: los 5 grupos.
  // Los 5 argumentos rotan entre 4 facetas cada uno. Facetas ≠ sinónimos: cada variante ataca
  // el mismo hecho por un lado distinto (mecánica del costo, acceso a crédito, hábito, calma,
  // propiedad). Regla que TODAS deben cumplir, sin excepción: apuntar HACIA ADELANTE, a lo que
  // el cliente gana al pagar. Ninguna puede apuntar hacia atrás ("si no paga, pierde/le pesa"):
  // eso las convierte en advertencia, y las advertencias son materia de [CONSECUENCIAS
  // PERMITIDAS], que es lista cerrada por razones legales. Tampoco pueden nombrar el bien
  // financiado (la app no guarda ese dato) ni dar tasas, cifras o cláusulas.
  const pick = a => a[Math.floor(Math.random()*a.length)];
  const FACETAS = [
    [ // 1 · abono parcial y mecánica del moratorio
      'abonar hoy aunque sea una parte baja el saldo sobre el que corren los moratorios — dejarlo crecer sale más caro que irlo bajando de a poco',
      'no necesita juntar el total para empezar: cualquier abono de hoy ya reduce el saldo sobre el que se calcula el moratorio',
      'un abono parcial trabaja a su favor — entre antes baje el saldo, menos moratorio se le va generando encima',
      'ir bajando el saldo de a poco le sale más barato que esperar a juntar todo, porque el moratorio corre sobre lo que queda pendiente'
    ],
    [ // 2 · historial crediticio
      'ponerse al corriente cuida su historial crediticio, que es lo que define su acceso a crédito futuro aquí y en cualquier otra institución',
      'un historial de pago sano es lo que le abre la puerta al siguiente crédito cuando lo necesite',
      'regularizarse ahora es lo que mantiene su historial en buen estado para lo que venga después',
      'quedar al corriente hoy le sostiene el historial para cuando vuelva a necesitar financiamiento'
    ],
    [ // 3 · táctica de calendario según su ingreso
      'si cobra por semana o quincena, apartar el pago apenas recibe su sueldo evita que el dinero se le vaya en otras cosas',
      'adelantar el pago apenas le cae el sueldo le quita el pendiente de encima antes de que el dinero se reparta',
      'apartar la cuota el mismo día que cobra vuelve el pago algo automático y deja de ser un pendiente cada semana',
      'si su ingreso entra en día fijo, amarrar el pago a ese día es la forma más simple de mantenerse al corriente'
    ],
    [ // 4 · tranquilidad / control
      'quedar al corriente le quita el pendiente de encima y le deja la cuenta tranquila',
      'regularizar la cuenta le cierra el tema y lo deja enfocarse en otras cosas',
      'ponerse al día le devuelve el control de su crédito',
      'con la cuenta al corriente, su crédito vuelve a ser solo su cuota y nada más'
    ],
    [ // 5 · cierre del crédito y propiedad plena (5º punto del manual, solo su mitad positiva)
      'al cubrir el último pago, lo que financió queda completamente suyo y el crédito cerrado',
      'cada abono lo acerca al último pago, que es el que cierra el crédito y lo deja como dueño pleno de lo que financió',
      'lo que lleva pagado es avance real: terminar de cubrirlo es lo que cierra el crédito y le da la propiedad completa',
      'el último pago cierra el crédito de forma definitiva y lo deja con lo que financió enteramente suyo y sin deuda pendiente'
    ]
  ];
  // Índices: 0 abono/moratorio · 1 historial · 2 calendario · 3 tranquilidad · 4 propiedad
  let idx = [0,1,2,3,4];
  if(solucionV==='liquidacion' || solucionV==='plan') idx = idx.filter(i=>i!==0);
  const PREFERENCIA_PERFIL = { buena:[1,3,4,2], regular:[2,0,1,3], batallozo:[0,2,3,4] };
  if(perfil && PREFERENCIA_PERFIL[perfil]){
    idx = PREFERENCIA_PERFIL[perfil].filter(i=>idx.includes(i)).slice(0,3);
    if(!idx.length) idx=[3]; // red de seguridad: la tranquilidad aplica a cualquier perfil
  }
  const args = idx.map(i=>pick(FACETAS[i]));
  if(soloLista) return args; // v2 arma su propio bloque; así no se duplica el pool verificado
  const usa = cuantos || 'uno, a lo más dos';
  return `[ARGUMENTOS DE CONVENCIMIENTO] Por qué le conviene a él pagar. Apóyate en ${usa} — el que embone con el ÁNGULO indicado más abajo. No los enumeres ni los uses todos:\n${args.map(x=>'- '+x).join('\n')}\nUsa estos argumentos SIEMPRE en positivo, como lo que el cliente gana al pagar. No los reformules como advertencia de lo que puede perder, ni menciones qué bien financió el crédito (ese dato no lo tienes) ni que pueda quedar sujeto a garantía o recuperación.`;
}

// ── Perfil de pago → estrategia de comunicación. Usa window.calidadPago(c) (ya calculado por la app)
// SOLO para calibrar cómo hablarle al cliente: qué argumento pega y qué sobra. NUNCA genera ni
// sugiere montos, descuentos ni condiciones — eso sigue siendo territorio de PAX y de la
// [ALTERNATIVA A OFRECER] manual. Si hay alternativa explícita, esa manda sobre el perfil.
const PERFILES_PAGO_IA = {
  buena:     'Cliente con buen historial de pago: este atraso es la excepción, no su costumbre. Háblale desde ese respeto — transmite que esto no es lo habitual en él y que se resuelve rápido para que su cuenta vuelva a estar como siempre. Nada de sermones ni de explicarle consecuencias básicas como si fuera moroso crónico.',
  regular:   'Cliente que sí paga pero con altibajos: se atrasa y se empareja. Su problema suele ser de orden más que de voluntad — apóyate en facilitarle el hábito (apartar el pago el día que le cae su ingreso, adelantarlo para quitarse el pendiente) más que en advertencias.',
  batallozo: 'Cliente al que le cuesta trabajo pagar: exigirle el total o sermonearlo solo lo aleja. Ve directo a la salida más alcanzable — el abono que sí pueda hacer hoy, mínima fricción, pregunta fácil de responder. Evita usar el historial crediticio como argumento central.'
};
function obtenerBloquePerfilIA(c){
  const q = window.calidadPago(c);
  const instr = q && PERFILES_PAGO_IA[q];
  if(!instr) return '';
  return `[PERFIL DEL CLIENTE] Cómo calibrar la persuasión con esta persona. No cambia el TONO elegido, no levanta ningún límite, y si más abajo hay una ALTERNATIVA A OFRECER explícita, esa define qué opción ofrecer — el perfil solo calibra cómo decirlo:\n${instr}`;
}

// ── Avance real del crédito: el argumento más fuerte que existe cuando el cliente ya recorrió
// la mayor parte (apela al esfuerzo ya invertido, es verificable y legalmente limpio). Solo se
// activa con ≥50% de avance — "lleva 3 de 40" desanima en vez de motivar. Como pagosRealizados
// puede ir atrás de la realidad (pagos hechos aún no capturados), el registro es un PISO:
// "al menos N" es siempre verdadero; una cifra exacta de lo que falta podría no serlo.
function obtenerBloqueAvanceIA(c, incluirMonto){
  const total = c.numeroPagos||0;
  const hechos = c.pagosRealizados||0;
  if(c.tipo==='ruta' || total<=0 || hechos<=0 || hechos/total < 0.5) return '';
  // Con el monto EXCLUIDO no se le dan números al modelo: dos rondas de prohibición no bastaron
  // para evitar que dedujera el monto multiplicando pagos × cuota. Sin pagos ni total no hay
  // nada que multiplicar — el avance se expresa solo como proporción cualitativa.
  if(!incluirMonto){
    const prop = hechos/total;
    const nivel = prop>=0.9 ? 'está a nada de terminar su crédito — la parte difícil ya la hizo'
               : prop>=0.75 ? 'ya cubrió la mayor parte de su crédito'
               : 'ya recorrió más de la mitad de su crédito';
    return `[AVANCE REAL] Este cliente ${nivel}. Si embona con el ÁNGULO, úsalo como argumento: lo que ya pagó es avance real y sería una pena frenarse ahora. Exprésalo SOLO así, como proporción cualitativa — no menciones números de pagos, ni cuántos le faltan, ni ningún monto.`;
  }
  return `[AVANCE REAL] Este cliente ya cubrió al menos ${hechos} de los ${total} pagos de su crédito. Si embona con el ÁNGULO, es tu mejor argumento: lo que ya pagó es avance real y está más cerca de terminar que de empezar — sería una pena frenarse ahora. OJO: el registro puede ir un paso atrás de la realidad, así que menciónalo siempre como piso ("ya lleva al menos ${hechos} pagos cubiertos", "ya recorrió la mayor parte de su crédito") y nunca afirmes una cifra exacta de lo que le falta, ni lo conviertas en dinero: PROHIBIDO multiplicar pagos por la cuota para deducir un monto de atraso o saldo.`;
}

// ═══ MOTOR DE VARIEDAD ═══
// El problema real de la monotonía: la variación por dados actúa sobre el contenido (ángulos,
// argumentos), pero la APERTURA y el CIERRE — lo primero y lo último que se lee — convergen a
// 2-3 fórmulas porque el formato fija presentación+firma y el few-shot solo muestra 3 saludos.
// Y la anti-repetición era POR CLIENTE, pero el gestor lee sus mensajes ENTRE clientes.
// Tres piezas: (1) estilos de apertura/cierre que dictan CÓMO tejer lo obligatorio, rotando;
// (2) memoria GLOBAL de fórmulas quemadas (últimas 6 aperturas y cierres reales, de cualquier
// cliente) que se le muestran al modelo como prohibidas; (3) namespaces por herramienta.
// ── ANCLAJE TEMPORAL ──
// El modelo NO tiene reloj ni calendario: no sabe qué día es hoy. Sin este bloque, el estilo de
// apertura que pide nombrar el día ("Buen jueves…") era lo ÚNICO que el modelo veía sobre días
// de la semana, así que copiaba el ejemplo literal y mandaba "buen jueves" cualquier día.
// Mismo problema latente con "mañana es su día de pago" y con el saludo por hora.
// Se recalcula en cada generación (no es constante de módulo): la app se deja abierta días.
function bloqueHoyIA(){
  const d=new Date();
  const DIAS=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
  const MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  const h=d.getHours();
  const saludo = h<12 ? 'buenos días' : (h<19 ? 'buenas tardes' : 'buenas noches');
  const momento = h<12 ? 'mañana' : (h<19 ? 'tarde' : 'noche');
  const hhmm = `${h}:${String(d.getMinutes()).padStart(2,'0')}`;
  return `[HOY — DATO REAL, ES LA ÚNICA FUENTE VÁLIDA DE FECHA Y HORA]
Hoy es ${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}. Son las ${hhmm}, es de ${momento}.
- Si nombras el día de la semana, tiene que ser "${DIAS[d.getDay()]}". PROHIBIDO nombrar cualquier otro.
- Si saludas por momento del día, es "${saludo}". PROHIBIDO otro.
- Los días que aparezcan en ejemplos, estilos de apertura o instrucciones son SOLO formato: nunca son el día de hoy.
- No digas "mañana", "ayer", "esta semana" ni "el fin de semana" salvo que puedas calcularlo contra esta fecha real.`;
}

const APERTURAS_ESTILO_IA = [
  'Arranca con el día de la semana REAL —el que dice [HOY], no el de este ejemplo— y su nombre ("Buen [día de HOY], [Nombre].") y preséntate al hilo, sin ceremonia.',
  'Arranca con su nombre a secas y una frase directa del asunto; tu presentación va integrada en esa misma frase, no en una aparte.',
  'Arranca con una pregunta corta ligada a su cuenta o a su día de pago, y preséntate inmediatamente después.',
  'Arranca presentándote primero, seco y breve ("[Gestor], de Controla Mx."), y saluda con su nombre justo después.',
  'Arranca usando su día de pago como gancho, solo si viene en los datos Y la cercanía te cuadra contra [HOY] ("Mañana es su día de pago, [Nombre]…" únicamente si de verdad es mañana), y preséntate enseguida.',
  'Arranca con un saludo distinto a "hola"/"buen día" ("¿Qué tal, [Nombre]?", "Muy buena tarde,") y preséntate al hilo.',
  'Arranca situando el momento según [HOY] ("Ya para cerrar la semana, [Nombre]…" solo si hoy es jueves o viernes; "Arrancando la semana," solo si es lunes o martes) y preséntate enseguida.',
  'Arranca con el asunto en frase mínima ("Su cuenta, [Nombre]:") y de inmediato saluda y preséntate.'
];
const CIERRES_ESTILO_IA = [
  'formula el cierre como DOS opciones concretas a elegir (estilo "¿me adelanta el abono ahora o lo vemos en la visita?").',
  'formula el cierre como pregunta abierta calibrada ("¿con cuánto arrancamos hoy?").',
  'formula el cierre pidiendo una hora exacta.',
  'formula el cierre como un mini-sí fácil ("¿le parece?", "¿lo resolvemos hoy?") justo después de plantear el paso.',
  'formula el cierre anclado a su día de pago (solo si viene en los datos).',
  'formula el cierre en una sola frase corta y directa, sin suavizantes.'
];
// Versión negociación: sin presentación ni saludo protocolar (ese modo continúa una conversación).
const APERTURAS_ESTILO_NEG = [
  'Entra directo por lo que el cliente dijo, con su nombre en medio de la frase, no al inicio.',
  'Entra por la salida más fácil primero, y reconoce lo que dijo en la segunda frase.',
  'Entra con un acuse corto ("Lo entiendo, [Nombre].") y pasa de inmediato a la propuesta.',
  'Entra con una pregunta que retome, parafraseadas, sus palabras.',
  'Entra sin su nombre en la primera frase; úsalo más adelante, donde dé cercanía.'
];
const CIERRES_ESTILO_NEG = [
  'formula el cierre como dos caminos a elegir, en tono de invitación.',
  'formula el cierre como pregunta abierta y suave ("¿qué cantidad siente que sí le sale hoy?").',
  'formula el cierre proponiendo tú el siguiente paso mínimo y pidiendo solo su "va".',
  'formula el cierre corto, de una frase, cálido y sin presión.'
];
function estiloAleatorioIA(pool){ return pool[Math.floor(Math.random()*pool.length)]; }
function variedadLeerIA(tool){
  try{ return JSON.parse(localStorage.getItem('iaVar:'+tool))||{a:[],c:[]}; }catch(e){ return {a:[],c:[]}; }
}
function variedadRegistrarIA(tool, texto){
  try{
    const lineas=String(texto).split('\n').map(x=>x.trim()).filter(Boolean);
    if(!lineas.length) return;
    const primera=lineas[0].slice(0,90);
    let ultima='';
    for(let i=lineas.length-1;i>=0;i--){
      const L=lineas[i];
      if(/Controla Mx|Gestor asignado/i.test(L)) continue;   // firma
      if(/^[\d\s\-+()·|]+$/.test(L)) continue;            // línea de teléfonos
      ultima=L.slice(0,90); break;
    }
    const v=variedadLeerIA(tool);
    v.a=[primera, ...v.a.filter(x=>x!==primera)].slice(0,6);
    if(ultima) v.c=[ultima, ...v.c.filter(x=>x!==ultima)].slice(0,6);
    localStorage.setItem('iaVar:'+tool, JSON.stringify(v));
  }catch(e){}
}
function bloqueVariedadIA(tool){
  const v=variedadLeerIA(tool);
  if(!v.a.length && !v.c.length) return '';
  const A=v.a.length?('Aperturas recientes — tu PRIMERA línea debe sonar distinta a TODAS estas:\n'+v.a.map(x=>'· "'+x+'"').join('\n')):'';
  const C=v.c.length?('Cierres recientes — tu petición final debe formularse distinto a TODOS estos:\n'+v.c.map(x=>'· "'+x+'"').join('\n')):'';
  return '[FÓRMULAS QUEMADAS — PROHIBIDO REPETIRLAS] Son de mensajes recientes a OTROS clientes; reusarlas delata plantilla:\n'+[A,C].filter(Boolean).join('\n');
}

// ── Anti-repetición con memoria real: el modelo ve el último mensaje que ESTE cliente recibió
// en ESTA etapa y se le exige abrir y argumentar distinto. Complementa (no sustituye) la
// rotación aleatoria de ángulos/few-shot: los dados varían la estadística, esto varía lo que
// el cliente efectivamente percibe. Clave por cliente+etapa en localStorage; se guarda solo
// tras generación exitosa. try/catch por si localStorage no está disponible.
function obtenerBloqueNoRepetirIA(clave, etapa){
  try{
    const prev = localStorage.getItem(`iaPrevMsg:${clave}:${etapa}`);
    if(!prev) return '';
    return `[NO REPETIR] Este cliente ya recibió antes el siguiente mensaje en esta misma etapa. Tu nuevo mensaje debe abrir con otra fórmula, apoyarse en otro argumento y no reciclar sus frases:\n"${prev}"`;
  }catch(e){ return ''; }
}
function guardarPrevMsgIA(clave, etapa, texto){
  try{ localStorage.setItem(`iaPrevMsg:${clave}:${etapa}`, String(texto).slice(0,500)); }catch(e){}
}

// ── MEMORIA DE CONVERSACIÓN para negociación (solo panel v1, por decisión de Angel) ──
// Independiente del anti-repetición de arriba: aquello evita repetir estilo, esto guarda el
// ida-y-vuelta real (lo que dijo el cliente / lo que se le mandó) para que el siguiente mensaje
// de negociación tenga coherencia con TODO el hilo, no solo con la última excusa pegada.
// Vive únicamente en localStorage del dispositivo — nunca sube a Firebase ni crea un cliente.
// Se autolimpia: cualquier turno vencido se descarta solo, sin que Angel tenga que
// borrar nada a mano (aunque también puede hacerlo con el botón 🗑 del panel).
//
// PLAZO: 30 días, no 3. Con 3 días el historial vencía ANTES de la siguiente visita semanal,
// así que el contexto nunca llegaba a servir. 30 días cubre el ciclo de cobranza completo.
// TURNOS: 20, no 14 — la importación de una conversación por OCR mete varios turnos de golpe.
// TOPE DE CLAVES: con 30 días de vida y llave por teléfono, la cartera rota y las conversaciones
// se acumulan (clientes que liquidan, contactos de campo de una sola vez). Sin tope, en un año
// se juntarían cientos de claves huérfanas y el modo de falla es feo: QuotaExceededError que los
// try/catch de abajo se tragan en silencio, y el historial deja de guardarse sin aviso.
const HISTORIAL_IA_MAX_TURNOS = 20;
const HISTORIAL_IA_MAX_DIAS = 30;
const HISTORIAL_IA_MAX_CLAVES = 200;

// ── Llave única de conversación ──
// El hilo real vive en WhatsApp, y WhatsApp se identifica por NÚMERO, no por la key del cliente
// en Firebase. Con llave por teléfono, un contacto atendido primero en Mensajes Directos y luego
// dado de alta en la base (o al revés) conserva un solo historial en vez de partirse en dos.
// Fallback a la key cruda del cliente cuando no hay teléfono capturado — así los historiales ya
// guardados bajo la key vieja no quedan huérfanos.
function claveHistorialIA(clienteKey){
  try{
    const c = (window.DB||{})[clienteKey];
    const tel = (c && c.telefono) ? String(c.telefono).replace(/\D/g,'').slice(-10) : '';
    if(tel.length===10) return 'tel:'+tel;
  }catch(e){}
  return clienteKey || '';
}

function _historialIALeerCrudo(clave){
  try{ const raw=localStorage.getItem(`iaHistorial:${clave}`); return raw?JSON.parse(raw):[]; }
  catch(e){ return []; }
}
function _historialIAEscribir(clave, turnos){
  try{
    if(turnos.length) localStorage.setItem(`iaHistorial:${clave}`, JSON.stringify(turnos));
    else localStorage.removeItem(`iaHistorial:${clave}`);
  }catch(e){}
}
// Lee y purga en el mismo paso: cualquier turno vencido se descarta y, si algo cambió, se
// reescribe de inmediato para que el dispositivo no siga cargando datos viejos en memoria.
function leerHistorialIA(clave){
  const turnos=_historialIALeerCrudo(clave);
  const limite=Date.now()-HISTORIAL_IA_MAX_DIAS*24*60*60*1000;
  const vigentes=turnos.filter(t=>t&&t.fecha&&t.fecha>=limite);
  if(vigentes.length!==turnos.length) _historialIAEscribir(clave, vigentes);
  return vigentes;
}
function agregarTurnoHistorialIA(clave, quien, texto){
  texto=String(texto||'').trim(); if(!texto) return;
  const turnos=leerHistorialIA(clave);
  const ultimo=turnos[turnos.length-1];
  // Evita duplicar si se regenera sin cambiar el texto pegado, o se manda dos veces seguidas.
  if(ultimo && ultimo.quien===quien && ultimo.texto===texto) return;
  turnos.push({quien, texto:texto.slice(0,600), fecha:Date.now()});
  while(turnos.length>HISTORIAL_IA_MAX_TURNOS) turnos.shift();
  _historialIAEscribir(clave, turnos);
}
function obtenerBloqueHistorialIA(clave){
  const turnos=leerHistorialIA(clave);
  if(!turnos.length) return '';
  const lineas=turnos.map(t=>`${t.quien==='cliente'?'Cliente':'Gestor'}: ${t.texto}`).join('\n');
  return `[HISTORIAL DE LA CONVERSACIÓN — últimos ${HISTORIAL_IA_MAX_DIAS} días, más antiguo primero] Esto ya se dijo antes de este mensaje nuevo. Mantén coherencia con esto: no repitas una oferta ya hecha como si fuera nueva, no ignores lo que el cliente ya aclaró, no contradigas lo que ya se le dijo.\n${lineas}`;
}
function borrarHistorialIA(clave){ try{ localStorage.removeItem(`iaHistorial:${clave}`); }catch(e){} }
function contarTurnosHistorialIA(clave){ return leerHistorialIA(clave).length; }
// Limpieza global al abrir la app: purga por completo cualquier historial cuyo último turno ya
// venció, para que el dispositivo no acumule datos de clientes/contactos sin actividad reciente.
// ── FICHA DE CONTACTO POR TELÉFONO ──
// El historial guarda lo que se dijo; esto guarda de QUIÉN se trata. Sin esto, el teléfono no
// puede funcionar como llave que recupera al contacto: cada vez habría que reescribir nombre,
// monto y días aunque ya se hubieran capturado antes para ese mismo número.
// Mismo ciclo de vida que el historial: se purga a los HISTORIAL_IA_MAX_DIAS y se borra con
// el botón Vaciar. Fusiona en vez de sobrescribir: un dato vacío nunca pisa uno bueno.
const CONTACTO_IA_PREFIJO='iaContacto:';
function leerContactoIA(clave){
  if(!clave) return null;
  try{
    const raw=localStorage.getItem(CONTACTO_IA_PREFIJO+clave);
    if(!raw) return null;
    const d=JSON.parse(raw);
    const limite=Date.now()-HISTORIAL_IA_MAX_DIAS*24*60*60*1000;
    if(!d || !d.actualizado || d.actualizado<limite){ localStorage.removeItem(CONTACTO_IA_PREFIJO+clave); return null; }
    return d;
  }catch(e){ return null; }
}
function guardarContactoIA(clave, datos){
  if(!clave || !datos) return;
  try{
    const prev=leerContactoIA(clave)||{};
    const out={...prev};
    for(const k of ['nombre','monto','dias','numCliente']){
      const v=datos[k];
      if(v!==undefined && v!==null && String(v).trim()!=='') out[k]=String(v).trim().slice(0,120);
    }
    out.actualizado=Date.now();
    localStorage.setItem(CONTACTO_IA_PREFIJO+clave, JSON.stringify(out));
  }catch(e){}
}
function borrarContactoIA(clave){ try{ localStorage.removeItem(CONTACTO_IA_PREFIJO+clave); }catch(e){} }
// Último turno del cliente: es lo que la negociación necesita como disparador, y evita que
// Angel vuelva a pegar a mano algo que la app ya leyó de la captura.
function ultimoMensajeClienteIA(clave){
  const t=leerHistorialIA(clave).filter(x=>x && x.quien==='cliente');
  return t.length ? t[t.length-1].texto : '';
}

function limpiarHistorialesViejosIA(){
  try{
    const limite=Date.now()-HISTORIAL_IA_MAX_DIAS*24*60*60*1000;
    const claves=Object.keys(localStorage).filter(k=>k.startsWith('iaHistorial:'));
    const vivas=[];
    for(const k of claves){
      try{
        const turnos=JSON.parse(localStorage.getItem(k)||'[]');
        const vigentes=turnos.filter(t=>t&&t.fecha&&t.fecha>=limite);
        if(vigentes.length){
          localStorage.setItem(k, JSON.stringify(vigentes));
          vivas.push({k, ultima:(vigentes[vigentes.length-1].fecha||0)});
        } else localStorage.removeItem(k);
      }catch(e){ localStorage.removeItem(k); }
    }
    // Tope global: si se pasa de HISTORIAL_IA_MAX_CLAVES, se tiran las conversaciones de
    // actividad más vieja primero. Es la red de seguridad contra el QuotaExceededError silencioso.
    if(vivas.length > HISTORIAL_IA_MAX_CLAVES){
      vivas.sort((a,b)=>a.ultima-b.ultima);
      const sobran = vivas.length - HISTORIAL_IA_MAX_CLAVES;
      for(let i=0;i<sobran;i++){
        try{
          localStorage.removeItem(vivas[i].k);
          localStorage.removeItem(CONTACTO_IA_PREFIJO+vivas[i].k.replace('iaHistorial:',''));
        }catch(e){}
      }
    }
    // Fichas de contacto vencidas: mismo plazo que el historial. Se purgan aparte porque una
    // ficha puede existir sin conversación (se capturó el dato pero nunca se escaneó el chat).
    for(const k of Object.keys(localStorage)){
      if(!k.startsWith(CONTACTO_IA_PREFIJO)) continue;
      try{
        const d=JSON.parse(localStorage.getItem(k)||'{}');
        if(!d.actualizado || d.actualizado<limite) localStorage.removeItem(k);
      }catch(e){ localStorage.removeItem(k); }
    }
  }catch(e){}
}

// ── Importación por lote (usada por la lectura de capturas de WhatsApp) ──
// Distinta de agregarTurnoHistorialIA: aquella compara solo contra el ÚLTIMO turno, lo cual basta
// para un mensaje suelto pero duplicaría todo si se vuelve a escanear el mismo chat. Aquí el
// dedupe es contra TODO el historial vigente, así que reimportar una captura ya leída no ensucia.
// La fecha es la de importación, no la del chat: las capturas rara vez muestran fecha completa.
// Efecto a tener presente: un chat importado vive HISTORIAL_IA_MAX_DIAS desde que se escanea.
function importarTurnosHistorialIA(clave, nuevos){
  if(!clave || !Array.isArray(nuevos) || !nuevos.length) return 0;
  const turnos=leerHistorialIA(clave);
  const vistos=new Set(turnos.map(t=>String(t&&t.texto||'').trim().toLowerCase()));
  let agregados=0;
  for(const n of nuevos){
    const texto=String((n&&n.texto)||'').trim();
    if(!texto) continue;
    const norm=texto.toLowerCase();
    if(vistos.has(norm)) continue;
    vistos.add(norm);
    turnos.push({quien: (n.quien==='gestor'?'gestor':'cliente'), texto:texto.slice(0,600), fecha:Date.now()});
    agregados++;
  }
  if(!agregados) return 0;
  while(turnos.length>HISTORIAL_IA_MAX_TURNOS) turnos.shift();
  _historialIAEscribir(clave, turnos);
  return agregados;
}

// ── Anti-repetición REAL entre mensajes a la misma persona ──
// iaPrevMsg solo guarda el último mensaje generado por la app. Esto va más lejos: toma los
// mensajes que el gestor efectivamente MANDÓ (incluidos los leídos de una captura, que la app
// nunca generó) y se los prohíbe al modelo como fórmulas quemadas.
function obtenerBloqueMisMensajesIA(clave){
  const mios=leerHistorialIA(clave).filter(t=>t && t.quien==='gestor');
  if(!mios.length) return '';
  const lista=mios.slice(-4).map(t=>'· "'+String(t.texto).slice(0,220)+'"').join('\n');
  return `[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — PROHIBIDO SONAR IGUAL] Tu mensaje nuevo debe abrir con otra fórmula, apoyarse en otro argumento y no reciclar sus frases ni su estructura:\n${lista}`;
}

// ── Diagnóstico de ocupación en el dispositivo (fila informativa en Ajustes) ──
// Chrome/Android contabilizan localStorage en UTF-16: 2 bytes por carácter, clave incluida.
function diagnosticoHistorialIA(){
  const r={conversaciones:0, turnos:0, contactos:0, kb:0};
  let chars=0;
  try{
    for(const k of Object.keys(localStorage)){
      const esHist=k.startsWith('iaHistorial:'), esCont=k.startsWith(CONTACTO_IA_PREFIJO);
      if(!esHist && !esCont) continue;
      const raw=localStorage.getItem(k)||'';
      chars += k.length + raw.length;
      if(esCont){ r.contactos++; continue; }
      r.conversaciones++;
      try{ r.turnos += (JSON.parse(raw)||[]).length; }catch(e){}
    }
  }catch(e){}
  r.kb = Math.round(chars*2/1024*10)/10;
  return r;
}
window.renderDiagnosticoHistorialIA = function(){
  const el=document.getElementById('ajustes-historial-diag'); if(!el) return;
  const d=diagnosticoHistorialIA();
  el.textContent = (d.conversaciones||d.contactos)
    ? `${d.conversaciones} conversación(es) · ${d.turnos} mensajes · ${d.contactos} contacto(s) · ≈${d.kb} KB de ~5,000 disponibles · se borran solos a los ${HISTORIAL_IA_MAX_DIAS} días`
    : `Sin conversaciones guardadas · se borran solas a los ${HISTORIAL_IA_MAX_DIAS} días`;
};
// El borrado, SIN preguntar. Lo llama la pantalla de Ajustes nativa,
// donde la pregunta ya la hizo un diálogo de Android: confirm() del
// navegador nace dentro del WebView, que ahí queda DEBAJO de la
// Activity, y dejaría la pantalla esperando una respuesta invisible.
window._iaVaciarHistoriales = function(){
  try{
    for(const k of Object.keys(localStorage)) if(k.startsWith('iaHistorial:')||k.startsWith(CONTACTO_IA_PREFIJO)) localStorage.removeItem(k);
  }catch(e){}
  window.renderDiagnosticoHistorialIA();
  if(window.renderHistorialDirInfo) window.renderHistorialDirInfo();
  try{ renderHistorialNegInfo(); }catch(e){}
};
window.vaciarHistorialesIA = function(){
  if(!confirm('¿Borrar TODAS las conversaciones guardadas en este dispositivo?\n\nSolo se borra el contexto que usa la IA. Los mensajes ya enviados por WhatsApp y los datos de tus clientes no se tocan.')) return;
  window._iaVaciarHistoriales();
};
limpiarHistorialesViejosIA(); // se ejecuta una vez al cargar la app

// UI del indicador de historial en el panel de negociación por cliente (ia-neg-*).
function renderHistorialNegInfo(){
  const el=document.getElementById('ia-neg-historial-info'); if(!el) return;
  const n = window._wk ? contarTurnosHistorialIA(claveHistorialIA(window._wk)) : 0;
  el.textContent = n>0 ? `💬 Historial: ${n} intercambio(s) guardado(s) (se borran solos después de ${HISTORIAL_IA_MAX_DIAS} días)` : '';
}
window.borrarHistorialNegociacionIA = function(){
  if(!window._wk) return;
  borrarHistorialIA(claveHistorialIA(window._wk));
  renderHistorialNegInfo();
  const msgNeg=document.getElementById('ia-neg-guardar-msg');
  if(msgNeg){ msgNeg.style.color='var(--muted)'; msgNeg.textContent='Historial de esta conversación borrado.'; setTimeout(()=>{ if(msgNeg) msgNeg.textContent=''; },2500); }
};

// ── Build visible para verificar EN PANTALLA qué versión corre (el síntoma "mis arreglos no
// cambian nada" suele ser caché HTTP/SW sirviendo el archivo viejo).
const BUILD_IA = 'build 10-ago-G · v100 · fix del crash de Cartera con carteras grandes (los clientes ya no viajan por Intent: limite de ~1MB del Binder mataba la app), sin duplicados al reintentar una importacion, y el recibo de importacion ahora vive en Firebase para poder deshacer desde cualquier telefono';

// ═══════════════════════════════════════════════════════════════════════
// PANEL V2 — versión completa hecha desde 0 (todas las opciones, cero bugs de estado)
// Diseño derivado de las fallas reales de esta app:
//   1. UN SOLO objeto de estado (V2) y UNA función que pinta TODO el panel desde él.
//      Regla de oro: cambiar un campo JAMÁS altera otro (el bug del checkbox que se
//      re-palomeaba al tocar la etapa es imposible por construcción).
//   2. FUENTE DE CIFRAS EXPLÍCITA — la pieza central que pidió Angel: a veces el monto y
//      las semanas los da el dispositivo oficial (PAX), no la base de datos. Tres opciones:
//        🚫 Sin cifras  → cero números en el mensaje (ni cuota)
//        🧮 App         → monto calculado del convenio (se MUESTRA el valor antes de generar;
//                          no disponible para ruta)
//        📟 PAX         → monto y semanas tal como los dio el dispositivo oficial (manual)
//   3. BRIEF SIEMPRE VISIBLE: una línea que resume exactamente qué se va a enviar, antes
//      de generar. Nada de sorpresas.
//   4. Prompt: siempre el constructor v2 (brief pre-arbitrado + checklist), que ya probó
//      ser el motor superior. El botón Generar y el área de resultado se COMPARTEN con v1;
//      window.generarMensajeIA despacha al panel activo.
// El panel v1 queda intacto detrás del toggle.
// ═══════════════════════════════════════════════════════════════════════

// ── Lector robusto de los campos manuales: extrae solo dígitos, así "1,500", "$1500" o
// "1.500" se leen como 1500. Con type=number, Android devolvía value='' ante una coma y el
// manual se ignoraba en silencio.
function leerNumeroManualIA(id){
  const el=document.getElementById(id);
  if(!el) return 0;
  const n=parseInt(String(el.value||'').replace(/[^\d]/g,''),10);
  return (isFinite(n)&&n>0)?n:0;
}

// ── Saldo calculado SOLO para convenios con datos completos. Para ruta (sin numeroPagos ni
// cuota de convenio) devuelve 0: la fórmula (numeroPagos − pagos) × cuota daba NaN con ruta,
// viajaba como "monto_en_atraso: NaN" y el modelo lo "arreglaba" inventando cifras ($1, etc.).
function calcularSaldoConvenioIA(c){
  if(!c || c.tipo==='ruta') return 0;
  const total=c.numeroPagos, cuota=c.cuotaSemanal;
  if(!(total>0) || !(cuota>0)) return 0;
  const s=Math.round(Math.max(0,(total-(c.pagosRealizados||0))*cuota));
  return isFinite(s)?s:0;
}

// ── Sanitización: arma [DATOS_CLIENTE] solo con lo que realmente existe, sin líneas negativas
// ("NO menciones X") que el modelo puede terminar interpretando como pie para inventar X.
// BLINDAJE ruta/NaN: ninguna línea numérica se emite con 0, NaN o valor inválido — una línea
// "cuota_semanal: 0" o "monto_en_atraso: NaN" invita al modelo a inventar. semanasAtraso es
// el atraso manual capturado por el gestor (opcional).
function construirBloqueDatosIA(c, cuotaNum, saldoNum, telefono, nombreGestor, incluirMonto, semanasAtraso, unidadAtraso){
  const l = [
    `cliente: "${c.nombre}"`,
    `numero_cliente: "${c.numCliente}"`
  ];
  // La cuota también queda detrás del checkbox: para el usuario, checkbox apagado = CERO
  // cifras en el mensaje (el modelo etiquetaba bien la cuota, pero una cifra es una cifra).
  if(incluirMonto && cuotaNum>0 && isFinite(cuotaNum)) l.push(`cuota_semanal: ${cuotaNum}`);
  if(c.diaPago) l.push(`dia_pago: "${c.diaPago}"`);
  if(incluirMonto && saldoNum>0 && isFinite(saldoNum)) l.push(`monto_en_atraso: ${saldoNum}`);
  // unidadAtraso ('dias'|'semanas', default semanas) — el nombre del campo debe nombrar la unidad
  // real: confundir días con semanas infla el atraso percibido ~7x en lo que el modelo escribe.
  if(semanasAtraso>0 && isFinite(semanasAtraso)) l.push(`${unidadAtraso==='dias'?'dias_de_atraso':'semanas_de_atraso'}: ${semanasAtraso}`);
  if(telefono) l.push(`telefonos_contacto: "${telefono}"`);
  if(nombreGestor) l.push(`nombre_gestor: "${nombreGestor}"`);
  return `[DATOS_CLIENTE]\n${l.join('\n')}`;
}


// ── Estado y render del Panel v2 (mensaje normal) ──

// ── LAS OPCIONES, diseñadas desde cero para cómo piensa un gestor en la calle ──
// SITUACIÓN: qué es verdad ahora mismo. Cinco reales del día a día; visita/seguimiento/última
// reusan EN VIVO las instrucciones verificadas de ETAPAS_IA (zona intocable); "pasé y no
// estaba" y "promesa incumplida" son nuevas, con reglas legales propias.
function _sitInstr(v){ const e=ETAPAS_IA.find(x=>x.v===v); return e?e.instr:''; }
const SITUACIONES_V2 = [
  {v:'visita', l:'📍 Visita hoy', instr:()=>_sitInstr('visita'), consec:'visita', diasOk:true, hora:false},
  {v:'noestaba', l:'🚪 Pasé y no estaba', consec:'visita', diasOk:true, hora:false,
   instr:()=>`El gestor ACUDIÓ HOY al domicilio registrado del cliente y no lo localizó — puede afirmarlo como hecho (él mismo lo constató).
- El objetivo es convertir la visita fallida en contacto: sin reproche por no haber estado, sin insinuar que se esconde.
- La cuenta puede describirse como "sigue pendiente" (hecho de registro); no dramatices la ausencia.
- NO menciones haber hablado con vecinos, familiares ni terceros, ni haber dejado recados con nadie.
- Pide algo fácil: a qué hora se le encuentra, o si prefiere resolver por este medio.`},
  {v:'seguimiento', l:'🔁 No sé si ya pagó', instr:()=>_sitInstr('seguimiento'), consec:'visita', diasOk:false, hora:false},
  {v:'promesa', l:'🤝 Promesa incumplida', consec:'visita', diasOk:false, hora:false,
   instr:()=>`El cliente se COMPROMETIÓ a un pago (fecha u monto pueden venir en el contexto) y en el registro del gestor aún no se refleja.
- PROHIBIDO acusarlo de mentir, de incumplir "otra vez" o de ignorar al gestor. El ancla es el ACUERDO, con neutralidad: "quedamos en", "lo acordado aún no se refleja".
- NO afirmes con certeza que no pagó: el registro puede ir atrás. SIEMPRE abre la puerta del comprobante ("si ya lo realizó, compárteme el comprobante y lo verifico").
- Si no pagó, normalízalo sin sermón y pide un paso concreto hoy (cantidad o nueva hora), en vez de otra promesa vaga.`},
  {v:'ultima', l:'⏰ Último aviso', instr:()=>_sitInstr('ultima'), consec:'ultima', diasOk:true, hora:true}
];
// OBJETIVO: qué cuenta como éxito de ESTE mensaje. Reemplaza al selector de producto — la
// salida concreta la eligen el modelo y el perfil (o PAX cuando aplique), no un chip.
const OBJETIVOS_V2 = [
  {v:'hoy', l:'💰 Que pague hoy', solInstr:'',
   cierre:'la última línea antes de la firma pide una respuesta concreta para HOY: qué cantidad y a qué hora. Un mensaje que no pide respuesta no cobra.'},
  {v:'responder', l:'📞 Que responda', solInstr:'',
   cierre:'la última línea antes de la firma pide ÚNICAMENTE una respuesta fácil (un sí, una hora, un "aquí ando") — en este mensaje NO se exige cantidad ni pago inmediato: el objetivo es reabrir el contacto, y presionar por dinero aquí lo espanta.'},
  {v:'salida', l:'🧩 Que acepte una salida', 
   solInstr:'Ofrece DOS caminos para regularizar (por ejemplo: abonar hoy lo que tenga disponible, o acordar un plan a su medida) — solo la posibilidad, sin definir exhibiciones, montos, fechas ni porcentajes: los detalles se acuerdan contigo o con el banco.',
   cierre:'la última línea antes de la firma pide que elija uno de los caminos ofrecidos o que proponga el suyo.'}
];
// PRESIÓN: el dial real de cobranza. Decide registro Y política de advertencias juntos,
// siempre dentro del marco legal (284 Bis: informar consecuencias reales ≠ intimidar).
const PRESIONES_V2 = [
  {v:'suave', l:'🕊️ Suave', consecOn:false,
   tono:'Cálido, cercano y de aliado: alguien que está del lado del cliente. PROHIBIDO mencionar consecuencias, advertencias, intereses moratorios, buró o acciones legales: este mensaje es 100% positivo — solo lo que el cliente gana al resolver.'},
  {v:'media', l:'⚖️ Media', consecOn:true,
   tono:'Profesional y claro, cordial sin frialdad. Convence primero por lo que el cliente gana; si adviertes algo, MÁXIMO UNA consecuencia de las permitidas, mencionada con serenidad y solo si la situación lo amerita.'},
  {v:'alta', l:'🔥 Alta', consecOn:true,
   tono:'Firme y directo: urgencia real, sin rodeos, sin faltar el respeto y sin intimidar. Apóyate en las consecuencias permitidas (máximo dos) y en pedir definición inmediata.'}
];
const EXTENSIONES_V2 = [
  {v:'corto', l:'✂️ Corto', instr:'2 a 3 líneas, directo al punto'},
  {v:'normal', l:'📄 Normal', instr:'4 a 6 líneas'},
  {v:'largo', l:'📚 Largo', instr:'7 a 10 líneas, desarrollando el argumento con calma'}
];

const V2_DEF = { situacion:'visita', objetivo:'hoy', presion:'media', extension:'normal', fuente:'sin', monto:'', dias:'', contexto:'', telefono:'' };
let V2 = {...V2_DEF};
const _v2Dig = v => { const n=parseInt(String(v||'').replace(/[^\d]/g,''),10); return (isFinite(n)&&n>0)?n:0; };

function _v2ChipRow(items, campo, actual){
  return items.map(o=>`<button type="button" class="ia-tono-chip${o.v===actual?' active':''}"${o.off?' style="opacity:.4" onclick="void(0)"':` onclick="window.v2Set('${campo}','${o.v}')"`}>${o.l}</button>`).join('');
}
function _v2Lbl(t){ return `<label style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;display:block;margin:10px 0 6px">${t}</label>`; }
function _v2Inp(id,ph,val,extra){ return `<input id="${id}" type="text" ${extra||''} placeholder="${ph}" value="${String(val||'').replace(/"/g,'&quot;')}" oninput="window.v2SetInput('${id}',this)" style="width:100%;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;box-sizing:border-box">`; }

function _v2SitObj(){ return SITUACIONES_V2.find(x=>x.v===V2.situacion)||SITUACIONES_V2[0]; }
function _v2PresionEf(){
  // Último aviso exige urgencia con consecuencias por diseño legal: suave se eleva a media (visible en el brief).
  return (V2.situacion==='ultima' && V2.presion==='suave') ? 'media' : V2.presion;
}
function v2BriefTexto(){
  const c=window.DB[window._wk]||{};
  const esRuta=c.tipo==='ruta';
  const sit=_v2SitObj();
  const ob=OBJETIVOS_V2.find(x=>x.v===V2.objetivo)||OBJETIVOS_V2[0];
  const prEf=_v2PresionEf();
  const pr=(PRESIONES_V2.find(x=>x.v===prEf)||{}).l||prEf;
  const ex=(EXTENSIONES_V2.find(x=>x.v===V2.extension)||{}).l||V2.extension;
  let cif;
  if(V2.fuente==='sin') cif='SIN cifras';
  else if(V2.fuente==='app'){
    const calc=calcularSaldoConvenioIA(c);
    cif=esRuta?'App n/d (ruta) → SIN cifras':(calc>0?('App $'+calc):'App sin datos → SIN cifras');
  } else {
    const m=_v2Dig(V2.monto), d=_v2Dig(V2.dias);
    cif='PAX '+(m?('$'+m):'sin monto')+(d?(' +'+d+' días'):'');
    if(d && !sit.diasOk) cif+=' (días se omiten en esta situación)';
  }
  const notas=[];
  if(prEf!==V2.presion) notas.push('presión↑media: Último aviso exige urgencia');
  if(V2.contexto.trim()) notas.push('con contexto de campo');
  return `${sit.l} · ${ob.l} · ${pr} · ${ex} · ${cif}${notas.length?' · '+notas.join(' · '):''}`;
}
function v2ActualizarBrief(){ const b=document.getElementById('ia2-brief'); if(b) b.textContent='Se enviará: '+v2BriefTexto(); }

function renderPanelV2(){
  try{
  const cont=document.getElementById('ia2-panel'); if(!cont) return;
  const c=window.DB[window._wk]||{};
  const esRuta=c.tipo==='ruta';
  const calc=calcularSaldoConvenioIA(c);
  const sit=_v2SitObj();
  const fuentes=[
    {v:'sin', l:'🚫 Sin cifras'},
    {v:'app', l:'🧮 App'+(esRuta?' (ruta: n/d)':(calc>0?(' ≈ $'+calc):' (sin datos)')), off:esRuta},
    {v:'pax', l:'📟 PAX (manual)'}
  ];
  cont.innerHTML =
    _v2Lbl('¿Qué está pasando?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${_v2ChipRow(SITUACIONES_V2.map(x=>({v:x.v,l:x.l})),'situacion',V2.situacion)}</div>`+
    _v2Lbl('¿Qué buscas con este mensaje?')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${_v2ChipRow(OBJETIVOS_V2.map(x=>({v:x.v,l:x.l})),'objetivo',V2.objetivo)}</div>`+
    _v2Lbl('Presión')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${_v2ChipRow(PRESIONES_V2.map(x=>({v:x.v,l:x.l})),'presion',V2.presion)}</div>`+
    _v2Lbl('Extensión')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${_v2ChipRow(EXTENSIONES_V2.map(x=>({v:x.v,l:x.l})),'extension',V2.extension)}</div>`+
    _v2Lbl('Cifras — ¿de dónde salen?')+`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">${_v2ChipRow(fuentes,'fuente',V2.fuente)}</div>`+
    (V2.fuente==='pax' ? `<div style="display:flex;gap:8px;margin-bottom:6px"><div style="flex:1">${_v2Inp('ia2-monto','Monto en atraso $ (del PAX)',V2.monto,'inputmode="numeric"')}</div><div style="flex:1">${_v2Inp('ia2-dias','Días de atraso (del PAX)',V2.dias,'inputmode="numeric"')}</div></div><div style="font-size:11px;color:var(--muted);margin-bottom:6px">Escribe EXACTAMENTE lo que muestra el dispositivo oficial.${!sit.diasOk?' En esta situación los días se omiten (no se afirma el impago).':''}</div>` : '')+
    _v2Lbl('Contexto de campo (opcional)')+`<textarea id="ia2-contexto" rows="2" placeholder="Lo que sabes de este caso: &quot;me dijo que cobra el viernes&quot;, &quot;es la tercera visita&quot;, &quot;su esposa dice que no vive ahí&quot;…" oninput="window.v2SetInput('ia2-contexto',this)" style="width:100%;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;resize:vertical;box-sizing:border-box">${String(V2.contexto||'').replace(/</g,'&lt;')}</textarea>`+
    _v2Lbl('Teléfonos a incluir (opcional)')+_v2Inp('ia2-telefono','Teléfono(s) de contacto',V2.telefono,'')+
    `<div id="ia2-brief" style="margin-top:12px;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px dashed var(--line);font-size:11px;color:var(--muted);font-family:'DM Mono',monospace"></div>`;
  v2ActualizarBrief();
  }catch(e){ console.error('[ConvAU renderPanelV2]', e); }
}
window.v2Set = function(campo, valor){ V2[campo]=valor; renderPanelV2(); }; // regla de oro: JAMÁS toca otro campo
window.v2SetInput = function(id, el){
  const mapa={'ia2-monto':'monto','ia2-dias':'dias','ia2-telefono':'telefono','ia2-contexto':'contexto'};
  const k=mapa[id]; if(!k) return;
  V2[k]=el.value; v2ActualizarBrief(); // sin re-render: el input no pierde el foco
};


// ── Generador del Panel v2 ──
window.generarMensajeIAv2 = async function(){
  const c=window.DB[window._wk]; if(!c) return;
  const btn=document.getElementById('ia-generar-btn');
  const sit=_v2SitObj();
  const ob=OBJETIVOS_V2.find(x=>x.v===V2.objetivo)||OBJETIVOS_V2[0];
  const prEf=_v2PresionEf();
  const pres=PRESIONES_V2.find(x=>x.v===prEf)||PRESIONES_V2[1];

  const etapaObj={v:sit.v, l:sit.l, instr:sit.instr()};
  const tonoObj={v:'presion-'+prEf, l:pres.l, instr:pres.tono};
  const solucionObj={v:'obj-'+ob.v, l:ob.l, instr:ob.solInstr};
  const extObj=EXTENSIONES_V2.find(x=>x.v===V2.extension)||EXTENSIONES_V2[1];
  const extensionInstr=`El mensaje debe tener ${extObj.instr}.`;

  // Fuente de cifras (Sin / App / PAX) — explícita y reflejada en el diagnóstico
  const esRuta=c.tipo==='ruta';
  const cuotaNum=Math.round(c.cuotaSemanal||0);
  let saldoNum=0, diasNum=0, incluirCifras=false, fuenteDesc='sin cifras';
  if(V2.fuente==='app' && !esRuta){
    saldoNum=calcularSaldoConvenioIA(c);
    incluirCifras=saldoNum>0;
    fuenteDesc=incluirCifras?('app $'+saldoNum):'app sin datos → sin cifras';
  } else if(V2.fuente==='pax'){
    saldoNum=_v2Dig(V2.monto); diasNum=_v2Dig(V2.dias);
    incluirCifras=saldoNum>0;
    fuenteDesc='PAX '+(incluirCifras?('$'+saldoNum):'sin monto')+(diasNum?(' +'+diasNum+'d'):'');
  }
  const diasEfectivos = sit.diasOk ? diasNum : 0;

  const nombreGestor=(localStorage.getItem('nombreGestor')||'').trim();
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // Hora límite: solo Último aviso, dentro del horario real L-D 8:00am-6:30pm (mismas reglas que v1)
  let horaLimiteLinea='';
  if(sit.hora){
    const horasValidas=[14,15,16,17,18], minutosValidos=[0,15,30,45];
    let h=horasValidas[Math.floor(Math.random()*horasValidas.length)];
    let m=minutosValidos[Math.floor(Math.random()*minutosValidos.length)];
    if(h===18 && m>30) m=30;
    const h12=h>12?h-12:h;
    horaLimiteLinea=`- Hora límite a usar HOY (dato real, horario de atención L-D 8:00am-6:30pm): ${h12}:${String(m).padStart(2,'0')}pm.`;
  }

  const perfilPago=window.calidadPago(c);
  const bloqueConsecuencias = pres.consecOn ? obtenerConsecuenciasIA(sit.consec) : '';
  const bloqueAvance=obtenerBloqueAvanceIA(c, incluirCifras);
  const bloqueNoRepetir=obtenerBloqueNoRepetirIA(window._wk, sit.v);
  const contexto=(V2.contexto||'').trim();
  const bloqueContexto = contexto ? `[CONTEXTO DE CAMPO] Información que el gestor anotó sobre este caso. Úsala para personalizar el mensaje; PARAFRASEA, nunca cites textual. Si dice que el cliente afirma haber pagado, NO pidas dinero: agradece el dato y pide el comprobante para verificarlo. Nunca la conviertas en reproche, acusación ni mención de terceros:\n"""${contexto}"""` : '';
  const bloqueDatos=construirBloqueDatosIA(c, cuotaNum, saldoNum, (V2.telefono||'').trim(), nombreGestor, incluirCifras, diasEfectivos, 'dias');

  const systemPrompt=construirSystemPromptV2IA({etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea, nombreGestor, firmaTelLinea, incluirMonto:incluirCifras, perfilPago, bloqueConsecuencias, bloqueAvance, bloqueNoRepetir, bloqueContexto, cierreInstr:ob.cierre});
  const userPrompt=bloqueDatos;
  console.log('[ConvAU IA] panel v2 · '+sit.v+'/'+ob.v+'/'+prEf+' · '+fuenteDesc); console.log('[ConvAU IA] systemPrompt:\n'+systemPrompt); console.log('[ConvAU IA] userPrompt:\n'+userPrompt);

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const esGemini3=modelo.startsWith('gemini-3');
        const genCfg=esGemini3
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

    let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
    texto=texto.replace(/^["'\u201C]|["'\u201D]$/g,'').trim();
    if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');
    if(data.candidates?.[0]?.finishReason==='MAX_TOKENS'){
      alert('⚠️ El mensaje se cortó por límite de tokens. Revísalo antes de enviar o genera con extensión más corta.');
    }

    guardarPrevMsgIA(window._wk, sit.v, texto);
    variedadRegistrarIA('ficha', texto);
    // ── Guardrail: revisión determinista del texto ya generado (ia-guardrail.js).
    // MODO REPORTE: no bloquea ni regenera, solo anota el resultado en la línea
    // de debug. Si tras unos días de campo no marca falsos positivos, aquí se
    // puede agregar el regenerado automático cuando gr.ok sea false.
    const gr=validarSalidaIA(texto,{contexto:'mensajes', permitirCifras:incluirCifras});
    const dbgEl=document.getElementById('ia-debug-linea');
    if(dbgEl) dbgEl.textContent=`${BUILD_IA} · panel v2 · ${sit.l} · ${ob.l} · ${pres.l} · ${fuenteDesc}${diasEfectivos?(' · '+diasEfectivos+' días'):''} · ${gr.resumen}`;
    document.getElementById('ia-preview').value=texto;
    document.getElementById('ia-resultado').style.display='block';
    document.getElementById('ia-guardar-msg').textContent='';
  }catch(e){
    console.error(e);
    alert('❌ No se pudo generar el mensaje: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

// ══════════════════════════════════════════════════════════════════════
// MOTOR DE PROMPT V2 (usado por el Panel v2 siempre, y por el Panel v1 cuando su selector
// "Motor del prompt" está en v2). ZONA INTOCABLE: [LÍMITES], consecuencias, instrucciones de
// ETAPAS_IA y fórmulas prohibidas son textuales de v1. Si editas los LÍMITES de v1, replica
// el cambio en LIMITES_V2_IA.
// ══════════════════════════════════════════════════════════════════════
let _iaPromptVersion = (function(){ try{ return localStorage.getItem('iaPromptVersion')==='v2' ? 'v2' : 'v1'; }catch(e){ return 'v1'; } })();
function renderPromptVersionChips(){
  const cont = document.getElementById('ia-pv-chips');
  if(!cont) return;
  cont.innerHTML = [{v:'v1',l:'⚙️ v1 (actual)'},{v:'v2',l:'🧪 v2 (experimental)'}].map(o=>
    `<button type="button" class="ia-tono-chip${o.v===_iaPromptVersion?' active':''}" onclick="window.setPromptVersionIA('${o.v}')">${o.l}</button>`
  ).join('');
}
window.setPromptVersionIA = function(v){
  _iaPromptVersion = (v==='v2')?'v2':'v1';
  try{ localStorage.setItem('iaPromptVersion', _iaPromptVersion); }catch(e){}
  renderPromptVersionChips();
};
renderPromptVersionChips();
(function(){ const t=document.getElementById('ia-build-tag'); if(t) t.textContent='· '+BUILD_IA; })(); // si NO ves este build en pantalla, corre un archivo viejo (caché)
// La fila "Versión instalada" de Ajustes estaba escrita a mano en el HTML y se
// quedó congelada en v67 durante quince entregas: dejó de ser un dato y pasó a
// ser una mentira que costó tiempo de diagnóstico. Ahora la pinta el build real.
(function(){ const v=document.getElementById('ar-version-sub'); if(v) v.textContent=BUILD_IA; })();

// Copia textual de los LÍMITES de v1 (zona intocable — ver nota del bloque).
const LIMITES_V2_IA = `[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo, tono o ángulo los levanta:
- Trata al cliente de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Si ofreces plan de pago, liquidación o reestructura, limítate a mencionar que la posibilidad existe y que los detalles se acuerdan contigo o con el banco — no definas exhibiciones, montos, fechas ni porcentaje de descuento.`;

// Copia textual de las fórmulas prohibidas de v1 (zona intocable).
const FORMULAS_PROHIBIDAS_V2_IA = `"Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente"`;

// Variación ESTRUCTURAL: cada generación sigue un orden de ideas distinto.
const ESQUELETOS_V2_IA = [
  'saludo y presentación → situación de la cuenta → salida u oferta → petición o pregunta de cierre',
  'saludo y presentación → lo que el cliente gana al resolver (el argumento del brief) → situación de la cuenta → petición o pregunta de cierre',
  'saludo y presentación → situación anclada al dato concreto del crédito (su cuota, su día de pago) → argumento breve → petición o pregunta de cierre',
  'saludo y presentación → la salida u oferta primero (lo fácil que es resolverlo) → situación de la cuenta → petición o pregunta de cierre',
  'saludo y presentación → pregunta que engancha (ligada a su cuenta o su día de pago) → situación → salida → cierre',
  'saludo y presentación → cierre-anticipo (la petición aparece temprano) → situación que la justifica → cierre reforzado en una frase',
  'saludo y presentación → situación en UNA sola frase seca → todo el resto es la salida y el beneficio → cierre'
];

// Perfil condensado para el brief (versión corta propia del motor v2).
const PERFILES_V2_IA = {
  buena:     'Cliente cumplido: este atraso es la excepción. Mensaje desde la confianza — esto no es lo habitual en él y se resuelve rápido. Sin sermón ni consecuencias básicas.',
  regular:   'Cliente con altibajos: gana la facilidad y el hábito (amarrar el pago a su día de ingreso) por encima de las advertencias.',
  batallozo: 'Cliente que batalla para pagar: vara baja — la salida alcanzable (el abono que sí pueda hoy) y pregunta fácil. Cero sermón; el historial crediticio no es el eje.'
};

// Contraejemplo etiquetado: marca la frontera por contraste, no solo por lista.
const CONTRAEJEMPLO_V2_IA = `"Estimado cliente: Espero que se encuentre bien. Por medio del presente me comunico para informarle que es importante mencionar que su cuenta presenta un atraso. Le solicito ponerse al corriente a la brevedad. Quedo a la espera de su respuesta. Atentamente, su gestor."`;

// Constructor del systemPrompt v2. Recibe todo ya resuelto; aquí solo se arbitra y arma el brief.
function construirSystemPromptV2IA(ctx){
  const { etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea,
          nombreGestor, firmaTelLinea, incluirMonto, perfilPago,
          bloqueConsecuencias, bloqueAvance, bloqueNoRepetir,
          bloqueContexto, cierreInstr } = ctx; // contexto de campo y cierre por objetivo (Panel v2)

  const argsCrudos = obtenerArgumentosIA(null, perfilPago, solucionObj.v, true).slice(0,2);
  const esqueleto = ESQUELETOS_V2_IA[Math.floor(Math.random()*ESQUELETOS_V2_IA.length)];
  const angulo = obtenerSemillaVariabilidadIA(etapaObj.v);
  const perfilLinea = perfilPago && PERFILES_V2_IA[perfilPago] ? PERFILES_V2_IA[perfilPago] : '';
  const ejemploBueno = (EJEMPLOS_FEWSHOT_IA[etapaObj.v]||EJEMPLOS_FEWSHOT_IA.seguimiento);
  const ejemplo = ejemploBueno[Math.floor(Math.random()*ejemploBueno.length)];
  const estiloApertura = estiloAleatorioIA(APERTURAS_ESTILO_IA);
  const estiloCierre = estiloAleatorioIA(CIERRES_ESTILO_IA);
  const bloqueVariedad = bloqueVariedadIA('ficha');

  const brief = [
    perfilLinea ? `- QUIÉN ES: ${perfilLinea}` : '',
    `- ÁNGULO: ${angulo}`,
    argsCrudos.length ? `- ARGUMENTO A FAVOR (usa el que mejor fluya; máximo los dos):\n  a) ${argsCrudos[0]}${argsCrudos[1] ? '\n  b) '+argsCrudos[1] : ''}` : '',
    solucionObj.instr ? `- ALTERNATIVA A OFRECER: ${solucionObj.instr}` : '',
    incluirMonto
      ? '- MONTO: preséntalo — igual que las semanas de atraso si vienen en los datos — como lo que muestra tu registro (ej. "su cuenta registra un atraso de $X"), nunca como cifra absoluta e indiscutible.'
      : '- MONTO: PROHIBIDO mencionar o calcular cualquier monto de atraso, saldo o total adeudado — no lo recibiste y no debes deducirlo de otros datos. PROHIBIDO también cualquier otra cifra monetaria, incluida la cuota semanal: mensaje SIN cifras — ancla lo concreto en su día de pago.',
    `- TONO: ${tonoObj.instr}`,
    `- LONGITUD: ${extensionInstr}`,
    `- APERTURA: ${estiloApertura} (La presentación como gestor de Controla Mx sigue siendo obligatoria — esto define CÓMO tejerla, no si va.)`,
    `- ESTRUCTURA: sigue este orden de ideas: ${esqueleto}. (El contenido de cada parte lo mandan la ETAPA y los LÍMITES.)`,
    '- CIERRE: ' + (cierreInstr || 'la última línea antes de la firma es SIEMPRE una petición o pregunta concreta y fácil de responder. Un mensaje que no pide respuesta no cobra.') + ' ESTILO DEL CIERRE: ' + estiloCierre
  ].filter(Boolean).join('\n');

  return `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, a partir de los datos del siguiente mensaje. No eres una IA ni te presentas como tal: eres el gestor.

${LIMITES_V2_IA}

${bloqueHoyIA()}

${bloqueConsecuencias}

[ETAPA] ${etapaObj.instr}
${horaLimiteLinea ? horaLimiteLinea + '\n- La hora límite es para su RESPUESTA (pide que conteste antes de esa hora); no condiciones el pago ni inventes consecuencias ligadas a esa hora.' : ''}${bloqueContexto ? '\n\n'+bloqueContexto : ''}

[BRIEF DE ESTE MENSAJE] Todo lo siguiente ya está decidido — tu único trabajo es redactarlo bien:
${brief}

[FORMATO]
- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca — siempre antes que cualquier dato del crédito.
- Menciona de forma natural que es sobre su crédito con Banco Azteca, con el número de cliente entre paréntesis una sola vez, cerca del inicio.
- Cierra con firma "Controla Mx | Gestor asignado" (después de teléfonos si se incluyeron).${firmaTelLinea ? '\n- Línea nueva justo después de la firma, con exactamente: '+firmaTelLinea : ''}
- Los montos llegan como número simple; preséntalos como moneda mexicana (ej. 1050 → $1,050).
- Escribe como el gestor en el momento, no como plantilla. Alterna sinónimos naturales de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente. Fórmulas prohibidas (delatan texto automatizado): ${FORMULAS_PROHIBIDAS_V2_IA}.

[EJEMPLO — ASÍ SÍ] Una forma válida de resolver esta etapa. Muestra solo el registro y el tipo de cierre — no copies su saludo, su orden ni su longitud, y tu mensaje debe sonar distinto:
${ejemplo}

[EJEMPLO — ASÍ NO] Esto es exactamente lo que NO debes producir (plantilla robótica: fórmulas prohibidas encadenadas, sin nombre, sin dato concreto, sin pregunta de cierre). Tu mensaje no debe parecerse a esto en nada:
${CONTRAEJEMPLO_V2_IA}${bloqueNoRepetir ? '\n\n'+bloqueNoRepetir : ''}${bloqueVariedad ? '\n\n'+bloqueVariedad : ''}

[CHECKLIST FINAL] Antes de emitir, verifica en silencio y corrige lo que falle:
1. Todo el mensaje trata al cliente de usted, sin un solo tuteo.
2. No aparece ninguna cifra que no esté en [DATOS_CLIENTE], ni ningún monto calculado o deducido.
3. La última línea antes de la firma cumple exactamente el CIERRE indicado en el brief.
4. No aparece ninguna fórmula de la lista prohibida ni el patrón del EJEMPLO — ASÍ NO.
5. Tu primera línea y tu petición final NO coinciden con ninguna de las FÓRMULAS QUEMADAS (si vienen) y siguen la APERTURA y el ESTILO DEL CIERRE del brief.

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá el cliente. Sin introducciones, sin notas, sin markdown y sin comillas envolviendo el texto. Empieza directo con el saludo.`;
}

window.generarMensajeIA = async function(){
  if(_iaPanelV2) return window.generarMensajeIAv2(); // el botón es compartido; despacha al panel activo
  const c=window.DB[window._wk]; if(!c) return;
  const btn=document.getElementById('ia-generar-btn');
  const telefono=document.getElementById('ia-telefono').value.trim();
  const etapaObj=ETAPAS_IA.find(e=>e.v===_iaEtapa) || ETAPAS_IA[0];
  let tonoObj=TONOS_IA.find(t=>t.v===_iaTono) || TONOS_IA[0];
  let solucionObj=SOLUCIONES_IA.find(s=>s.v===_iaSolucion) || SOLUCIONES_IA[0];
  let solucionEf=_iaSolucion;

  const lineasCustom=parseInt(document.getElementById('ia-lineas-custom').value,10);
  let extensionInstr;
  if(lineasCustom && lineasCustom>0){
    extensionInstr=`El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom===1?'':'s'} (ni más ni menos).`;
  } else {
    const extObj=EXTENSIONES_IA.find(e=>e.v===_iaExtension);
    extensionInstr=`El mensaje debe tener ${extObj ? extObj.instr : '4 a 6 líneas'}.`;
  }

  const cuotaNum=Math.round(c.cuotaSemanal||0);
  const pagosHechos=c.pagosRealizados||0;
  // Saldo blindado: 0 para ruta o datos incompletos (nunca NaN). El manual manda si viene.
  const montoManual=leerNumeroManualIA('ia-monto-manual');
  const atrasoManual=leerNumeroManualIA('ia-atraso-manual');
  const saldoNum = montoManual>0 ? montoManual : calcularSaldoConvenioIA(c);
  // Flag EFECTIVO: checkbox encendido Y monto real que mostrar. Ruta sin manual → nunca hay monto.
  let incluirMontoEfectivo = _iaIncluirMonto; // gobierna TODAS las cifras; con saldo 0 el builder simplemente no emite monto
  // Semanas de atraso: solo del campo manual, y nunca en 'seguimiento' (esa etapa no afirma el impago).
  let semanasEfectivas = (_iaEtapa!=='seguimiento' && atrasoManual>0) ? atrasoManual : 0;
  const nombreGestor=(localStorage.getItem('nombreGestor')||'').trim();
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // Hora límite real: solo aplica en la etapa "última advertencia", y siempre dentro
  // del horario real de operación (L-D 8:00am-6:30pm). Nunca se inventa ni se sale
  // de ese rango, y nunca se usa en otras etapas.
  let horaLimiteLinea = '';
  if(_iaEtapa==='ultima'){
    const horasValidas=[14,15,16,17,18]; // 2pm a 6pm en punto; el tope real es 6:30pm
    const minutosValidos=[0,15,30,45];
    let h=horasValidas[Math.floor(Math.random()*horasValidas.length)];
    let m=minutosValidos[Math.floor(Math.random()*minutosValidos.length)];
    if(h===18 && m>30) m=30; // nunca rebasar 6:30pm
    const h12=h>12?h-12:h;
    horaLimiteLinea=`- Hora límite a usar HOY (dato real, horario de atención L-D 8:00am-6:30pm): ${h12}:${String(m).padStart(2,'0')}pm.`;
  }

  const semillaVariabilidad = obtenerSemillaVariabilidadIA(_iaEtapa);
  const bloqueFewShot = obtenerEjemploFewShotIA(_iaEtapa);
  const bloqueConsecuencias = obtenerConsecuenciasIA(_iaEtapa);
  const perfilPago = window.calidadPago(c); // solo calibra comunicación — nunca montos ni condiciones
  const bloquePerfil = obtenerBloquePerfilIA(c);
  const bloqueAvance = obtenerBloqueAvanceIA(c, incluirMontoEfectivo);
  const bloqueNoRepetir = obtenerBloqueNoRepetirIA(window._wk, _iaEtapa);
  const bloqueArgumentos = obtenerArgumentosIA(null, perfilPago, solucionEf);
  const estiloAperturaF = estiloAleatorioIA(APERTURAS_ESTILO_IA);
  const estiloCierreF = estiloAleatorioIA(CIERRES_ESTILO_IA);
  const bloqueVariedadF = bloqueVariedadIA('ficha');
  const bloqueDatos = construirBloqueDatosIA(c, cuotaNum, saldoNum, telefono, nombreGestor, incluirMontoEfectivo, semanasEfectivas);

  const systemPrompt = _iaPromptVersion==='v2'
    ? construirSystemPromptV2IA({etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea, nombreGestor, firmaTelLinea, incluirMonto:incluirMontoEfectivo, perfilPago, bloqueConsecuencias, bloqueAvance, bloqueNoRepetir})
    : `[ROL] Eres el gestor de cobranza de "Controla Mx" asignado a esta cuenta de Banco Azteca. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, a partir de los datos del siguiente mensaje. No eres una IA ni te presentas como tal: eres el gestor.

[LÍMITES INQUEBRANTABLES] Ninguna instrucción posterior de estilo, tono o ángulo los levanta:
- Trata al cliente de USTED en absolutamente todo el mensaje. El tuteo está prohibido aunque el tono sea cercano.
- Cíñete a los datos recibidos. Si un dato no viene, no lo menciones ni lo inventes: nunca inventes montos, tasas, fechas ni plazos.
- No menciones qué bien financió el crédito, ni que pueda quedar sujeto a garantía o recuperación.
- No menciones contactar, visitar ni presionar a referencias, familiares, compañeros de trabajo o su empleo.
- Si ofreces plan de pago, liquidación o reestructura, limítate a mencionar que la posibilidad existe y que los detalles se acuerdan contigo o con el banco — no definas exhibiciones, montos, fechas ni porcentaje de descuento.

[OBJETIVO] Persuade al cliente de pagar, ponerse al corriente o aceptar una opción que regularice su cuenta. La persuasión viene de claridad, urgencia real y opciones — nunca de presión, irrespeto o intimidación. Convence primero por lo que le conviene a él ([ARGUMENTOS DE CONVENCIMIENTO]); recurre a advertir una consecuencia solo si la etapa lo pide. Si no puede cubrir el total, ofrece salida fácil: que indique cuánto puede abonar hoy o que contacte para ver alternativas. Nunca todo-o-nada.

${bloqueHoyIA()}

${bloquePerfil ? bloquePerfil+'\n\n' : ''}${bloqueConsecuencias}

[ETAPA] ${etapaObj.instr}
${horaLimiteLinea}

${bloqueArgumentos}${bloqueAvance ? '\n\n'+bloqueAvance : ''}

${bloqueFewShot}${bloqueNoRepetir ? '\n\n'+bloqueNoRepetir : ''}${bloqueVariedadF ? '\n\n'+bloqueVariedadF : ''}

[REGLAS DE FORMATO]
- Abre saludando al cliente por su nombre y preséntate${nombreGestor ? ` como "${nombreGestor}"` : ' como su gestor'} de Controla Mx, encargado de su cuenta con Banco Azteca. El saludo y la presentación van SIEMPRE primero, antes del atraso, el monto o cualquier dato del crédito.
- Menciona de forma natural que es sobre su crédito con Banco Azteca.
- Número de cliente entre paréntesis, una sola vez, cerca del inicio (ej: "seguimiento a su cuenta (número de cliente)").
- El cierre del cuerpo, justo antes de la firma, es SIEMPRE una petición o pregunta concreta y fácil de responder (cuánto puede abonar hoy, a qué hora se le localiza, si realizará su pago hoy) — nunca una afirmación suelta ni la firma sola. Un mensaje que no pide respuesta no cobra.
${incluirMontoEfectivo ? '- Presenta el monto en atraso — y las semanas de atraso si vienen en los datos — como lo que muestra tu registro (ej. "su cuenta registra un atraso de $X"), nunca como cifra absoluta e indiscutible: si el cliente hizo un pago muy reciente aún no reflejado, el mensaje debe seguir siendo correcto.' : '- En este mensaje está PROHIBIDO mencionar cualquier monto de atraso, saldo pendiente o total adeudado — no lo recibiste y no debes calcularlo ni deducirlo de otros datos. PROHIBIDO también mencionar cualquier otra cifra monetaria, incluida la cuota semanal: este mensaje va SIN cifras — ancla lo concreto en su día de pago.'}
- Cierra con firma "Controla Mx | Gestor asignado" (después de teléfonos si se incluyeron).
${firmaTelLinea ? '- Línea nueva justo después de la firma, con exactamente: '+firmaTelLinea : ''}
- Los montos llegan como número simple; en el mensaje final preséntalos como moneda mexicana (ej. 1050 → $1,050).

[INSTRUCCIÓN DE REDACCIÓN] Tu guía de estilo para ESTE mensaje:
- TONO Y REGISTRO: ${tonoObj.instr}
- LONGITUD: ${extensionInstr}
- ÁNGULO: ${semillaVariabilidad} (define en qué se apoya el mensaje, no su registro: el registro lo manda el TONO de arriba).${solucionObj.instr ? '\n- ALTERNATIVA A OFRECER: '+solucionObj.instr : ''}
- APERTURA: ${estiloAperturaF} (la presentación obligatoria de las REGLAS DE FORMATO se teje siguiendo esto — define el CÓMO, no el si va).
- ESTILO DEL CIERRE: ${estiloCierreF}
- VARIACIÓN: escribe como lo haría el gestor en el momento, no como plantilla. Trata al cliente de USTED en todo el mensaje. Alterna los sinónimos naturales de "pago"/"atraso": abono, regularizar, ponerse al corriente, rezago, pendiente. Está prohibido usar estas fórmulas, que delatan un texto automatizado: "Espero que se encuentre bien", "Recuerde que", "Es importante mencionar", "Me comunico para", "Le contacto para/de", "El motivo de este mensaje", "Quedo a la espera de su respuesta", "Atentamente", "Sin más por el momento", "Por medio del presente".

[SALIDA] Genera ÚNICAMENTE el texto final del mensaje que leerá el cliente. Sin introducciones tipo "Aquí tienes el mensaje", sin notas al pie, sin markdown y sin comillas envolviendo el texto. Empieza directo con el saludo.`;

  const userPrompt = bloqueDatos;
  console.log('[ConvAU IA] motor='+_iaPromptVersion+' etapa='+_iaEtapa+' incluirMonto=', _iaIncluirMonto, 'efectivo=', incluirMontoEfectivo, 'saldo=', saldoNum, 'semanas=', semanasEfectivas); console.log('[ConvAU IA] systemPrompt:\n'+systemPrompt); console.log('[ConvAU IA] userPrompt:\n'+userPrompt); // diagnóstico: ver EXACTAMENTE qué se envió

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
    let data=null, lastErr=null;
    for(const modelo of MODELOS){
      try{
        const esGemini3 = modelo.startsWith('gemini-3');
        // thinking apagado en ambos modelos: la tarea es redacción directa (no
        // razonamiento multi-paso), así que el "pensamiento" solo gasta tokens sin
        // mejorar el resultado. maxOutputTokens bajado porque el mensaje final es corto.
        // topP/topK acotan el muestreo para que la variabilidad de temperature no derive
        // en incoherencia: topK recorta el diccionario a las 40 palabras más probables antes
        // de aplicar temperature, topP arma el grupo dinámico que suma 90% de probabilidad.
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

    // Concatenar TODOS los parts que no sean 'thought': con gemini-3 el pensamiento puede
    // ocupar parts[0] y dejar el texto visible en posiciones posteriores (lección ya
    // aplicada en Mensajes Directos; aquí faltaba portarla).
    let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
    texto=texto.replace(/^["'“]|["'”]$/g,'').trim();
    if(!texto) throw new Error('Respuesta vacía, intenta de nuevo.');

    // Si el modelo se queda sin presupuesto, el texto llega cortado a media frase.
    if(data.candidates?.[0]?.finishReason==='MAX_TOKENS'){
      alert('⚠️ El mensaje se cortó por límite de tokens. Revísalo y complétalo antes de enviar, o genera de nuevo con una extensión más corta.');
    }
    guardarPrevMsgIA(window._wk, _iaEtapa, texto); // memoria anti-repetición por cliente+etapa
    variedadRegistrarIA('ficha', texto); // memoria GLOBAL de aperturas/cierres (entre clientes)
    const gr=validarSalidaIA(texto,{contexto:'mensajes', permitirCifras:incluirMontoEfectivo, lineasEsperadas:(lineasCustom&&lineasCustom>0)?lineasCustom:0});
    const dbgEl=document.getElementById('ia-debug-linea');
    if(dbgEl) dbgEl.textContent = `${BUILD_IA} · panel v1 · motor ${_iaPromptVersion} · checkbox monto: ${_iaIncluirMonto?'✓':'✗'} · manual leído: ${montoManual>0?'$'+montoManual:'—'} · semanas: ${semanasEfectivas>0?semanasEfectivas:'—'} · enviado al modelo: ${incluirMontoEfectivo?'monto $'+saldoNum:'SIN monto'} · ${gr.resumen}`;
    document.getElementById('ia-preview').value=texto;
    document.getElementById('ia-resultado').style.display='block';
    document.getElementById('ia-guardar-msg').textContent='';
  }catch(e){
    console.error(e);
    alert('❌ No se pudo generar el mensaje: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.enviarMensajeIA=function(){
  const c=window.DB[window._wk]; if(!c) return;
  const texto=document.getElementById('ia-preview').value.trim();
  if(!texto){alert('No hay mensaje para enviar.');return;}
  const tel=c.telefono.replace(/\D/g,'');
  const url=`https://wa.me/52${tel}?text=${encodeURIComponent(texto)}`;
  window.open(url,'_blank');
  agregarTurnoHistorialIA(claveHistorialIA(window._wk), 'gestor', texto); // memoria de conversación
};

window.guardarMensajeIA=async function(){
  const texto=document.getElementById('ia-preview').value.trim();
  const msg=document.getElementById('ia-guardar-msg');
  if(!texto){msg.style.color='var(--red)'; msg.textContent='⚠️ No hay mensaje para guardar.'; return;}
  try{
    await window.push(PERSREF, {texto, etapa:_iaEtapa, tono:_iaTono, fecha:Date.now()});
    msg.style.color='var(--green)'; msg.textContent='✅ Plantilla guardada. Ya aparece abajo para reusarla.';
    setTimeout(()=>{ if(msg.textContent.includes('guardada')) msg.textContent=''; },3500);
  }catch(e){
    console.error(e);
    msg.style.color='var(--red)'; msg.textContent='❌ Error al guardar. Intenta de nuevo.';
  }
};

// ══════════════════════════════════════════════════════════════════════
// MODO NEGOCIACIÓN — función totalmente aparte de generarMensajeIA.
// Mientras generarMensajeIA informa/cobra y dedica solo un párrafo a negociar,
// esta función genera un mensaje que ES la negociación completa: postura de
// aliado, reactiva a la excusa del cliente, sin advertencias, con varias
// alternativas presentadas juntas.
//
// TODO SU CONTENIDO ES PROPIO — no comparte pools con el mensaje normal:
//   · EXTENSIONES_NEGOCIACION_IA      (no EXTENSIONES_IA)
//   · SOLUCIONES_NEGOCIACION_IA       (no SOLUCIONES_IA)
//   · ANGULOS_NEGOCIACION_IA          (no ANGULOS_IA)
//   · EJEMPLOS_FEWSHOT_NEGOCIACION_IA (no EJEMPLOS_FEWSHOT_IA)
//   · obtenerArgumentosNegociacionIA  (no obtenerArgumentosIA)
//   · construirBloqueDatosNegociacionIA (no construirBloqueDatosIA)
//   · lista propia de fórmulas prohibidas
// La razón: cualquier pool compartido reaparece casi textual cuando el mismo
// cliente recibe los dos mensajes, y delata el sistema automatizado.
// NUNCA llama a obtenerConsecuenciasIA: este mensaje es exclusivamente
// positivo, sin ninguna advertencia legal.
//
// TAMPOCO re-identifica: sin presentación, sin nombre de gestor, sin nombre de
// empresa ni banco, sin número de cliente, sin teléfonos y SIN FIRMA. Todo eso
// ya se dio en el mensaje de cobranza que abrió la conversación; repetirlo en
// el siguiente turno es el tic que delata al bot. Esos datos ni siquiera se le
// pasan al modelo — lo que no recibe, no lo escribe.
//
// Lo único deliberadamente idéntico son restricciones de CORRECCIÓN, no de
// estilo — variarlas sería un bug, no variedad: los límites legales
// (CONDUSEF / 284 Bis), el formato de moneda y la config de modelo/fetch.
// ══════════════════════════════════════════════════════════════════════

// ── Puente hacia el script principal (inline, no importable como módulo ESM): exponemos
// en window lo que el HTML principal necesita leer de este archivo. ──
window.resetPanelIA = resetPanelIA;
window.ETAPAS_IA_LABEL = ETAPAS_IA_LABEL;
window.TONOS_IA_LABEL_LEGACY = TONOS_IA_LABEL_LEGACY;

// ── Exports ESM reales, consumidos por ia-shared.js, ia-negociacion.js, centro-envio.js,
// ia-legal.js e ia-directos.js. ──
export {
  BUILD_IA, renderPanelV2,
  ETAPAS_IA, ETAPAS_IA_LABEL, TONOS_IA, TONOS_IA_LABEL, TONOS_IA_LABEL_LEGACY,
  EXTENSIONES_IA, SOLUCIONES_IA, ANGULOS_IA,
  APERTURAS_ESTILO_IA, CIERRES_ESTILO_IA, APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG,
  PRESIONES_V2, GEMINI_PROXY_URL, PERSREF,
  construirBloqueDatosIA, obtenerArgumentosIA, obtenerEjemploFewShotIA,
  obtenerConsecuenciasIA, obtenerSemillaVariabilidadIA, calcularSaldoConvenioIA,
  variedadRegistrarIA, estiloAleatorioIA, bloqueVariedadIA, leerNumeroManualIA,
  bloqueHoyIA,
  guardarPrevMsgIA, agregarTurnoHistorialIA, obtenerBloqueHistorialIA,
  claveHistorialIA, importarTurnosHistorialIA, obtenerBloqueMisMensajesIA,
  leerContactoIA, guardarContactoIA, borrarContactoIA, ultimoMensajeClienteIA,
  contarTurnosHistorialIA, borrarHistorialIA, HISTORIAL_IA_MAX_DIAS,
  obtenerBloqueNoRepetirIA, renderHistorialNegInfo, resetPanelIA,
  _v2Dig, _v2Lbl
};

// ═══════════════════════════════════════════════════════════════════════════
// ESCANEO DE ALTA DE CLIENTE — llena el formulario desde una foto
// ═══════════════════════════════════════════════════════════════════════════
// Mismo motor que el escaneo PAX de Mensajes Directos, otra finalidad: precargar la ficha
// completa desde el contrato de convenio impreso o desde la pantalla del PAX.
//
// REGLA CENTRAL, y no es cosmética: estas cifras alimentan TODO el cálculo del convenio
// (saldo, avance, calidad de pago, mensajes con monto). Un número mal leído se propaga en
// silencio a todo lo demás. Por eso el prompt prohíbe calcular, inferir o completar: solo
// transcribe lo que se ve, y lo que no aparezca se queda en null para que Angel lo capture.
// La tarjeta de confirmación muestra TODO lo leído antes de tocar un solo campo.
const ALTA_SCAN_PROMPT = `Esta imagen es UNA de estas tres cosas, y primero tienes que decidir cuál:
(A) un convenio de pago impreso de Banco Azteca,
(B) la pantalla de la app PAX con datos de un cliente,
(C) la pantalla "Cobranza y Préstamo" del Sistema Regional (SRCyC), con las secciones "Datos del Cliente", "Domicilio del Cliente", "Información del Crédito" e "Historial de Pedidos",
(D) la pantalla "Estado de Cuenta Operativo" del mismo SRCyC, con las secciones "Información del Pedido", "Información del Cliente", "Información del Crédito" e "Información de Gestión". Este es el formato MÁS COMPLETO: si la imagen es esta, prioriza sus campos.
Puede tener reflejos, brillo, estar en ángulo o fotografiada de una pantalla — lee a través de eso.

Extrae ÚNICAMENTE lo que aparezca LITERALMENTE. Sin inventar, sin calcular, sin deducir, sin redondear:
- numCliente: "ID del cliente" en el SRCyC (formato tipo 0101-08757-5796-62), o el folio de cliente/contrato en los otros formatos.
- nombre: nombre completo del titular.
- telefono: el "Telefono Celular" a 10 dígitos (solo dígitos). Si solo hay teléfono fijo, usa ese. Si el campo trae un guion o está vacío, null.
- domicilio: en el SRCyC arma UNA sola línea juntando Calle, Número Exterior, Número Interior, Colonia, Municipio, Estado y C.P., en ese orden y separados por comas. Omite las partes que digan "SN" o estén vacías. En los otros formatos, el domicilio tal como venga.
- tipo: "convenio" SOLO si el documento define explícitamente un plan con número de pagos; "ruta" solo si lo dice explícitamente. En el SRCyC, si "Plan de Pago" dice "SIN PLAN", devuelve null — no lo adivines.
- diaPago: día de la semana de pago, con inicial mayúscula: Lunes, Martes, Miércoles, Jueves, Viernes, Sábado o Domingo. Si no aparece, null.
- deudaTotal: en el SRCyC es el "Saldo Total". En un convenio impreso, el importe total del convenio. Solo dígitos.
- pagoInicial: enganche o pago inicial, solo si aparece con ese nombre. En el SRCyC normalmente NO existe: null.
- numeroPagos: cantidad de pagos pactados, solo si está impresa. En el SRCyC normalmente NO existe: null.
- cuotaSemanal: importe de CADA pago semanal pactado, solo si el documento lo dice con ese sentido. ATENCIÓN: en el SRCyC, "Pago Requerido", "Pago Sugerido", "Pago para Liquidar" y "Pago en App" NO son la cuota semanal — son otra cosa. Si solo ves esos, devuelve null.

SI LA IMAGEN ES EL "ESTADO DE CUENTA OPERATIVO" (formato D), usa exactamente estas equivalencias:
- nombre: "Cliente Titular".
- numCliente: "Cliente Único".
- telefono: "Teléfono Movil".
- diaPago: el valor de "Día de Pago" (aparece en Información del Pedido).
- numeroPagos: el valor de "Plazo" (es el número de recibos del crédito).
- cuotaSemanal: el importe de "Pago Normal". NO uses "Pago en Sucursal" ni "Pago en la App", que son variantes con descuento.
- deudaTotal: el importe de "= Saldo Original". Es el total del crédito y debe cuadrar con Plazo × Pago Normal. NO uses "Saldo Actual", "Saldo Total" ni "Saldo capital": esos son lo que resta hoy, no el total pactado.
- pagoInicial: el importe de "Enganche" (en Información de Gestión). Si trae un guion o está vacío, null.
- tipo: si "Periodo de Crédito" dice "Semanal" y hay un "Plazo" numérico, es "convenio".
- fechaInicio: la "Fecha del Primer Recibo de Crédito", en formato AAAA-MM-DD. Si viene "27/06/2026 $250.00", toma solo la fecha.

ADEMÁS, solo si la imagen es de cualquiera de los dos formatos del SRCyC, llena también estos (si no, déjalos en null):
- srcSaldoTotal, srcPagoRequerido, srcPagoSugerido, srcPagoLiquidar: los importes junto a "Saldo Total", "Pago Requerido", "Pago Sugerido" y "Pago para Liquidar" (solo dígitos, ignora la parte de "se le bonifica").
- srcPeriodoAtraso: el número de la columna "Periodo Atraso" del renglón con saldo pendiente.
- srcImporteAtraso, srcMoratorio: los importes de "Importe Atraso" y "Moratorio" del total o del renglón vigente.
- srcPlanPago: el texto junto a "Plan de Pago" (por ejemplo "SIN PLAN"), o el "Segmento de Cartera" si es el formato D.
- srcSaldoActual: el importe de "=Saldo Actual" o "= Saldo Total" (lo que resta hoy).
- srcProximoRecibo: el texto de "Fecha de Pago de su Próximo Recibo".
- srcRecibosAtrasados: el número de "Recibos Atrasados".

REGLAS ESTRICTAS:
- Si un dato NO aparece, devuélvelo null. NUNCA lo calcules a partir de los otros.
- PROHIBIDO dividir deuda entre pagos para obtener la cuota, o deuda entre cuota para obtener los pagos. Solo se transcribe lo impreso.
- Si un número está borroso y dudas de un dígito, devuelve null en vez de adivinar. Es preferible que falte a que esté mal.
- Importes sin símbolo de moneda, sin comas y sin decimales si son enteros.
- Si la imagen no es ninguno de los tres formatos, devuelve todo en null.

Responde ÚNICAMENTE con este JSON, sin texto extra, sin explicación, sin markdown ni comillas triples:
{"formato":null,"numCliente":null,"nombre":null,"telefono":null,"domicilio":null,"tipo":null,"diaPago":null,"deudaTotal":null,"pagoInicial":null,"numeroPagos":null,"cuotaSemanal":null,"srcSaldoTotal":null,"srcPagoRequerido":null,"srcPagoSugerido":null,"srcPagoLiquidar":null,"srcPeriodoAtraso":null,"srcImporteAtraso":null,"srcMoratorio":null,"srcPlanPago":null,"srcSaldoActual":null,"srcProximoRecibo":null,"srcRecibosAtrasados":null,"fechaInicio":null}`;

let _altaScanPendiente = null;

const ALTA_CAMPOS = [
  {k:'numCliente',   id:'f-num',       l:'N° de cliente'},
  {k:'nombre',       id:'f-nombre',    l:'Nombre'},
  {k:'telefono',     id:'f-tel',       l:'Teléfono'},
  {k:'domicilio',    id:'f-domicilio', l:'Domicilio'},
  {k:'tipo',         id:'f-tipo',      l:'Tipo'},
  {k:'diaPago',      id:'f-dia',       l:'Día de pago'},
  {k:'deudaTotal',   id:'f-deuda',     l:'Deuda total'},
  {k:'pagoInicial',  id:'f-inicial',   l:'Pago inicial'},
  {k:'numeroPagos',  id:'f-npagos',    l:'N° de pagos'},
  {k:'cuotaSemanal', id:'f-cuota',     l:'Cuota semanal'},
  {k:'fechaInicio',  id:'f-fecha',     l:'Fecha inicio'},
  {k:'notas',        id:'f-notas',     l:'Notas'}
];

/**
 * Núcleo reutilizable de la lectura por Gemini: llama al modelo, parsea
 * y normaliza el resultado. Reutilizado por escanearAltaCliente()
 * (flujo <input> de siempre, sin cambios de comportamiento) y por
 * analizarEscaneoNativo() (flujo desde la hoja nativa de Nuevo Cliente)
 * — NUNCA se duplica el prompt ni la normalización, solo cambia de
 * dónde viene la imagen. Devuelve {lim, avisoCuadre} o lanza un Error
 * con mensaje amigable, igual que antes.
 */
async function _analizarImagenAlta(b64, mimeType){
  const MODELOS=['gemini-3.1-flash-lite-preview','gemini-2.5-flash'];
  let data=null, lastErr=null;
  for(const modelo of MODELOS){
    try{
      const esGemini3=modelo.startsWith('gemini-3');
      const genCfg = esGemini3
        ? {maxOutputTokens:900,temperature:0.1,thinkingConfig:{thinkingLevel:'MINIMAL'}}
        : {maxOutputTokens:900,temperature:0.1,thinkingConfig:{thinkingBudget:0}};
      const res=await fetch(
        GEMINI_PROXY_URL,
        {method:'POST', headers:{'Content-Type':'application/json'},
         body:JSON.stringify({
           modelo,
           contents:[{parts:[{inline_data:{mime_type:mimeType||'image/jpeg', data:b64}}, {text:ALTA_SCAN_PROMPT}]}],
           generationConfig:genCfg
         })}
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
    if(m){ try{ ex=JSON.parse(m[0]); }catch(e2){} }
  }
  if(!ex) throw new Error('La respuesta no vino en JSON válido. Toma la foto más de frente y vuelve a intentar.');

  // Normalización: los importes y conteos deben quedar como números limpios.
  // OJO CON EL DINERO: quitar TODO lo que no sea dígito convierte "$5,000.00" en 500000 —
  // un error de 10x que se propagaría en silencio a saldo, cuota y mensajes con monto.
  // Convención mexicana: la coma separa miles y el punto los decimales.
  const num = v => {
    if(v==null) return null;
    let t=String(v).replace(/[^\d.,]/g,'');
    if(!t) return null;
    // Un separador seguido de EXACTAMENTE 3 dígitos es de miles, no decimal: en pesos nunca
    // hay 3 decimales, así que "12.500" son doce mil quinientos, no doce con cinco.
    const soloUno = (t.match(/[.,]/g)||[]).length===1;
    if(soloUno && /[.,]\d{3}$/.test(t)){
      t=t.replace(/[.,]/g,'');
    } else {
      const ultimoPunto=t.lastIndexOf('.'), ultimaComa=t.lastIndexOf(',');
      if(ultimoPunto>-1 && ultimoPunto>ultimaComa){      // 5,000.00 -> punto decimal
        t=t.replace(/,/g,'');
      } else if(ultimaComa>-1 && /,\d{1,2}$/.test(t)){   // 5000,50 -> coma decimal
        t=t.replace(/\./g,'').replace(',','.');
      } else {                                          // 5,000,000 -> separadores de miles
        t=t.replace(/[.,]/g,'');
      }
    }
    const n=Math.round(parseFloat(t));
    return (isFinite(n) && n>=0) ? String(n) : null;
  };
  const lim = {
    numCliente:   ex.numCliente!=null ? String(ex.numCliente).trim().slice(0,40) : null,
    nombre:       ex.nombre!=null ? String(ex.nombre).trim().slice(0,80) : null,
    telefono:     ex.telefono!=null ? String(ex.telefono).replace(/\D/g,'').slice(-10) : null,
    domicilio:    ex.domicilio!=null ? String(ex.domicilio).trim().slice(0,200) : null,
    tipo:         (ex.tipo==='convenio'||ex.tipo==='ruta') ? ex.tipo : null,
    diaPago:      null,
    deudaTotal:   num(ex.deudaTotal),
    pagoInicial:  num(ex.pagoInicial),
    numeroPagos:  num(ex.numeroPagos),
    cuotaSemanal: num(ex.cuotaSemanal)
  };
  if(lim.telefono && lim.telefono.length<10) lim.telefono=null;

  // Cifras propias del SRCyC. NO se mapean a los campos del convenio: "Pago Requerido",
  // "Pago Sugerido" y "Pago para Liquidar" son conceptos distintos de la cuota semanal, y
  // meterlos ahí desalinearía saldo, avance y los montos de los mensajes. Van a Notas,
  // etiquetados, para que Angel los tenga a la vista sin contaminar la aritmética.
  const mny = v => { const n=num(v); return n ? '$'+Number(n).toLocaleString('es-MX') : null; };
  const notas=[];
  // Fecha de inicio del convenio: solo si viene en AAAA-MM-DD, que es lo que espera <input type=date>.
  lim.fechaInicio = (ex.fechaInicio && /^\d{4}-\d{2}-\d{2}$/.test(String(ex.fechaInicio).trim()))
    ? String(ex.fechaInicio).trim() : null;

  if(ex.srcPlanPago)           notas.push('Segmento/plan: '+String(ex.srcPlanPago).trim().slice(0,40));
  if(mny(ex.srcSaldoActual))   notas.push('Saldo actual (lo que resta hoy): '+mny(ex.srcSaldoActual));
  if(ex.srcProximoRecibo)      notas.push('Próximo recibo: '+String(ex.srcProximoRecibo).trim().slice(0,40));
  if(num(ex.srcRecibosAtrasados)!=null) notas.push('Recibos atrasados: '+num(ex.srcRecibosAtrasados));
  if(mny(ex.srcSaldoTotal))    notas.push('Saldo total: '+mny(ex.srcSaldoTotal));
  if(mny(ex.srcPagoRequerido)) notas.push('Pago requerido: '+mny(ex.srcPagoRequerido));
  if(mny(ex.srcPagoSugerido))  notas.push('Pago sugerido: '+mny(ex.srcPagoSugerido));
  if(mny(ex.srcPagoLiquidar))  notas.push('Pago para liquidar: '+mny(ex.srcPagoLiquidar));
  if(mny(ex.srcImporteAtraso)) notas.push('Importe en atraso: '+mny(ex.srcImporteAtraso));
  if(mny(ex.srcMoratorio))     notas.push('Moratorio: '+mny(ex.srcMoratorio));
  if(num(ex.srcPeriodoAtraso)!=null) notas.push('Periodos de atraso: '+num(ex.srcPeriodoAtraso));
  lim.notas = notas.length ? ('Leído del Sistema Regional el '+new Date().toLocaleDateString('es-MX')+':\n· '+notas.join('\n· ')) : null;
  const DIAS=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
  if(ex.diaPago){
    const d=String(ex.diaPago).toLowerCase();
    const hit=DIAS.find(x=>x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')===d.normalize('NFD').replace(/[\u0300-\u036f]/g,''));
    if(hit) lim.diaPago=hit;
  }

  // Verificación de coherencia. En el Estado de Cuenta Operativo, Plazo × Pago Normal debe dar
  // el Saldo Original. Si no cuadra, algún dígito se leyó mal — y un error aquí desalinea todo
  // el convenio. No se corrige solo: se le avisa a Angel para que lo revise contra la pantalla.
  let avisoCuadre='';
  const _np=Number(lim.numeroPagos), _cu=Number(lim.cuotaSemanal), _dt=Number(lim.deudaTotal);
  if(_np>0 && _cu>0 && _dt>0){
    const esperado=_np*_cu;
    const desvio=Math.abs(esperado-_dt)/_dt;
    if(desvio>0.02) avisoCuadre=`⚠️ No cuadra: ${_np} pagos × $${_cu.toLocaleString('es-MX')} = $${esperado.toLocaleString('es-MX')}, pero la deuda leída es $${_dt.toLocaleString('es-MX')}. Revisa esos tres números contra la pantalla antes de aplicar.`;
  }

  const leidos=ALTA_CAMPOS.filter(c=>lim[c.k]!=null);
  if(!leidos.length) throw new Error('No se leyó ningún dato. Acerca más la cámara o mejora la luz.');

  return {lim, avisoCuadre};
}

window.escanearAltaCliente = async function(inputEl){
  const file = inputEl && inputEl.files && inputEl.files[0];
  if(inputEl) inputEl.value='';
  if(!file) return;

  const btn=document.getElementById('alta-scan-btn');
  const estadoEl=document.getElementById('alta-scan-estado');
  const confirmEl=document.getElementById('alta-scan-confirm');
  _altaScanPendiente=null;
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  if(btn){ btn.disabled=true; btn.style.opacity='0.5'; }
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='🔄 Leyendo la imagen…'; }

  try{
    const b64 = await new Promise((res,rej)=>{
      const r=new FileReader();
      r.onload=()=>res(String(r.result).split(',')[1]||'');
      r.onerror=()=>rej(new Error('No se pudo leer la imagen.'));
      r.readAsDataURL(file);
    });

    const {lim, avisoCuadre} = await _analizarImagenAlta(b64, file.type||'image/jpeg');
    _altaScanPendiente=lim;

    if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent='Revisa antes de aplicar 👇'; }
    if(confirmEl){
      const esc=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      const leidos=ALTA_CAMPOS.filter(c=>lim[c.k]!=null);
      const filas=ALTA_CAMPOS.map(c=>{
        const v=lim[c.k];
        const el=document.getElementById(c.id);
        const ocupado = el && String(el.value||'').trim()!=='';
        if(v==null) return `<div style="color:var(--muted)">${c.l}: <em>no se leyó — captúralo tú</em></div>`;
        return `<div>${c.l}: <strong>${esc(v)}</strong>${ocupado?' <span style="color:var(--amber)">(ya tiene valor, no se toca)</span>':''}</div>`;
      }).join('');
      confirmEl.innerHTML=`<div style="padding:10px 12px;border-radius:8px;border:2px solid var(--line);background:var(--bg);font-size:12px">
        ${avisoCuadre?`<div style="margin-bottom:8px;padding:6px 8px;border-radius:6px;background:rgba(255,120,69,.12);color:var(--amber)">${avisoCuadre}</div>`:''}
        <div style="margin-bottom:8px"><strong>Se leyeron ${leidos.length} de ${ALTA_CAMPOS.length} datos.</strong> Verifícalos contra el documento antes de aplicar — las cifras alimentan todo el cálculo del convenio.</div>
        <div style="max-height:210px;overflow:auto;padding-right:4px;line-height:1.7">${filas}</div>
        <div style="display:flex;gap:8px;margin-top:10px">
          <button type="button" class="btn btn-primary" style="flex:1" onclick="window.aplicarAltaScan()">✅ Aplicar</button>
          <button type="button" class="ia-btn" style="flex:1" onclick="window.descartarAltaScan()">✖ Descartar</button>
        </div>
      </div>`;
      confirmEl.style.display='block';
    }
  }catch(e){
    console.error('[ConvAU escanearAltaCliente]', e);
    if(estadoEl){ estadoEl.style.color='var(--red)'; estadoEl.textContent='❌ '+(e.message||'Error al leer la imagen.'); }
  }finally{
    if(btn){ btn.disabled=false; btn.style.opacity='1'; }
  }
};

/**
 * Variante para la hoja nativa de Nuevo Cliente: recibe un dataURL
 * completo (con el prefijo "data:image/...;base64,xxxx", el mismo
 * formato que ya entrega window.__tomarFotoNativa()), reutiliza
 * EXACTAMENTE el mismo análisis (_analizarImagenAlta) sin duplicar el
 * prompt ni la normalización, y expone el resultado en variables
 * globales que Kotlin sondea — mismo patrón ya usado para fotos/
 * ubicación (window.__nuevoCliente*). La REVISIÓN antes de aplicar
 * (mismo principio de seguridad: nunca se escribe un dato leído sin
 * que el gestor lo confirme) se construye del lado nativo con este
 * resultado, no aquí — esta función solo analiza.
 */
window.analizarEscaneoNativo = async function(dataUrl){
  window.__nuevoClienteScanRes = null;
  window.__nuevoClienteScanErr = null;
  try{
    const b64 = String(dataUrl).split(',')[1] || '';
    const mimeType = (String(dataUrl).match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
    const {lim, avisoCuadre} = await _analizarImagenAlta(b64, mimeType);
    // Se guarda como OBJETO directo, no pre-convertido a JSON.stringify:
    // así el único stringify que ocurre es el del propio sondeo de
    // Kotlin (que envuelve TODO en un solo JSON.stringify), evitando un
    // doble escapado que solo complicaría el parseo sin ningún
    // beneficio real.
    window.__nuevoClienteScanRes = {lim, avisoCuadre};
  }catch(e){
    window.__nuevoClienteScanErr = String((e && e.message) || e || 'error');
  }
};

window.aplicarAltaScan = function(){
  const d=_altaScanPendiente; if(!d) return;
  const puestos=[];
  for(const c of ALTA_CAMPOS){
    const v=d[c.k]; if(v==null) continue;
    const el=document.getElementById(c.id); if(!el) continue;
    // Solo campos vacíos: lo que Angel escribió manda siempre sobre lo que leyó la cámara.
    if(String(el.value||'').trim()!=='') continue;
    el.value=v; puestos.push(c.l);
  }
  _altaScanPendiente=null;
  const confirmEl=document.getElementById('alta-scan-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  // El tipo decide qué campos de pago se muestran, y el resumen depende de todos ellos.
  try{ if(window.actualizarCamposPago) window.actualizarCamposPago('f'); }catch(e){}
  try{ if(window.actualizarResumenNuevo) window.actualizarResumenNuevo(); }catch(e){}
  const estadoEl=document.getElementById('alta-scan-estado');
  if(estadoEl){
    estadoEl.style.color = puestos.length ? 'var(--green)' : 'var(--muted)';
    estadoEl.textContent = puestos.length
      ? `✅ Se llenaron: ${puestos.join(', ')}`
      : 'Sin cambios: todos esos campos ya tenían valor.';
  }
};

window.descartarAltaScan = function(){
  _altaScanPendiente=null;
  const confirmEl=document.getElementById('alta-scan-confirm');
  if(confirmEl){ confirmEl.style.display='none'; confirmEl.innerHTML=''; }
  const estadoEl=document.getElementById('alta-scan-estado');
  if(estadoEl){ estadoEl.style.color='var(--muted)'; estadoEl.textContent=''; }
};
