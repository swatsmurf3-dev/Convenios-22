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
import { MODELOS_REDACCION, configGeneracionIA, extensionEfectivaIA } from './ia-nucleo.js';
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
let _smsFiltroZonas = [];        // [] = todas; multi-selección, se resetea al abrir
let _smsEtapaPanel = 'eligiendo'; // eligiendo · mandando · resumen
let _smsHoras = {};              // clave -> "14:32" del envío
let _smsQuienAbierto = false;    // acordeón "Quién escribe"
let _smsComoAbierto = false;     // acordeón "Cómo suena"
let _smsEnviadosAbierto = false; // desplegable bajo el contador

// Mismas listas que usa la ficha individual: una sola fuente para los
// rótulos, para que "Última advertencia" se llame igual en las dos.
const SMS_ETAPAS = ETAPAS_IA;
const SMS_TONOS = TONOS_IA;
const SMS_EXTENSIONES = EXTENSIONES_IA;
let _smsGenerando = false;       // hay una tanda de generación corriendo
let _smsTandaId = 0;             // sube al abrir el panel: invalida la tanda anterior

// ── Cuántas tarjetas se pintan a la vez ──
// El panel se repinta ENTERO en cada toque (removeAllViews + reconstruir).
// Con 60 pendientes generados eran 815 vistas por toque, 60 de ellas
// EditText re-maquetando 8 KB de texto en el hilo de UI: medio segundo de
// pantalla trabada entre tocar Enviar y que abriera WhatsApp, y el teclado
// cerrándose si estabas corrigiendo algo.
//
// El flujo real es tocar Enviar, ir a WhatsApp, volver y tocar otra vez.
// Nadie recorre las sesenta. Se pintan el que sigue y los próximos tres;
// lo enviado se colapsa a una cifra. Ver _smsClavesVentana().
const SMS_VENTANA = 4;
const SMS_REVISAR_MAX = 4;

// '' ya significa "todas", así que los clientes SIN zona necesitan una
// marca propia para poder filtrarse. Sin esto quedaban fuera de cualquier
// filtro y, en cuanto se filtraba, eran invisibles pero seguían en la cola
// de envío. "Sin zona" es una zona más — lo dice el diccionario de datos.
const SMS_SIN_ZONA = '\u0000sinzona';

// El mismo mosaico fantasma de Hoy (ver `_rutaListaAJson()` del lado
// nativo): quien trae `ordenRuta` está en la ruta del banco de HOY,
// tenga o no una `zona` real. Manda por encima de la zona para filtrar
// y contar — igual que en Hoy, donde ese cliente sale del hexágono de
// su colonia y entra solo al de "Ruta de hoy" — porque mezclarlo con
// una zona real de mismo nombre lo haría fusionable con ella.
const SMS_RUTA_HOY = '\u0000rutahoy';

/** La zona con la que se filtra y se cuenta, no la que se guarda: un
 *  cliente con `ordenRuta` puesto cae en el mosaico fantasma aunque
 *  tenga una `zona` real de sobra. */
function _smsZonaEfectiva(c){
  return c.ordenRuta!=null ? SMS_RUTA_HOY : (c.zona || SMS_SIN_ZONA);
}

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
      etapa:_smsEtapa, tono:_smsTono, extension:_smsExtension, fuente:_smsFuente,
      horas:_smsHoras,
      // La plantilla también: si no, al volver de WhatsApp con la pestaña
      // muerta se restauraba fuente='plantilla' con el recuadro vacío, y
      // Generar contestaba "Escribe una plantilla primero".
      plantilla:_smsPlantillaNat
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
    // MEMORIA GANA SOBRE DISCO en lo que ya está generado. En un
    // arranque limpio la memoria está vacía y manda el disco, que es lo
    // normal. Pero si el panel se reabre con una tanda a medias, el
    // disco puede ir por detrás: reemplazar en vez de fundir borraba
    // mensajes ya generados que todavía no se habían guardado.
    _smsMensajes=Object.assign({}, d.mensajes||{}, _smsMensajes);
    _smsEstado=Object.assign({}, d.estado||{}, _smsEstado);
    _smsSeleccion=_smsSeleccion.size ? _smsSeleccion : new Set(d.seleccion||[]);
    _smsEnviados=new Set([...(d.enviados||[]), ..._smsEnviados]);
    _smsOrden=d.orden||[];
    _smsAbiertoK=d.abiertoK||null;
    _smsEtapa=d.etapa||'visita';
    _smsTono=d.tono||'formal';
    _smsExtension=d.extension||'normal';
    _smsFuente=d.fuente||'ia';
    _smsPlantillaNat=d.plantilla||'';
    _smsHoras=Object.assign({}, d.horas||{}, _smsHoras);
    return Object.keys(_smsMensajes).length>0;
  }catch(e){ console.warn('No se pudo leer el avance de envío:', e); return false; }
}

/**
 * SOLO LOS DE HOY. Pendientes de hoy + ruta de hoy, sin cobrar hoy.
 *
 * ═══ LOS VENCIDOS DE OTROS DÍAS SE QUITARON (17-ago-2026) ═══
 *
 * Antes esta lista copiaba los tres grupos de renderHoy, incluidos los
 * vencidos de cualquier otro día. En una cartera de 300 clientes eso da
 * 119 personas en una sola tanda — se vio en campo. Y no es un problema
 * de tamaño nada más:
 *
 *  · 119 llamadas seguidas a la IA son diez o veinte minutos de pantalla
 *    y una parte choca con el límite por minuto, que además es
 *    compartido entre todos los gestores.
 *  · Mandar 119 mensajes de cobro de un jalón no es trabajar una ruta.
 *    El día de pago es la razón legítima para escribirle a alguien; un
 *    barrido de todo el que deba algo, no.
 *  · Un vencido de otro día se atiende en su visita o desde su ficha,
 *    donde el gestor lo ve y decide uno por uno.
 *
 * La lista sigue siendo la jornada: quién te toca hoy.
 *
 * Cada cliente devuelto lleva _smsOrigen ('pendiente'|'ruta') solo para
 * la etiqueta del panel; no se guarda en Firebase ni se usa fuera de aquí.
 */
// ═══════════════════════════════════════════════════════════════════
// MEMORIA DE UN SOLO REPINTADO
// ═══════════════════════════════════════════════════════════════════
//
// Armar el panel llamaba a _smsPendientesHoy() CINCO veces: una para la
// lista, otra dentro de _smsVisibles(), otra en _smsEnCola(), otra en
// _smsClavesRevisar() y otra en el catálogo de zonas. Cada una recorre
// los 300 clientes de la cartera y, por cada uno, su historial de pagos
// buscando si ya cobró hoy. Son unos 12.000 pasos por toque, y el toque
// repinta.
//
// El resultado es idéntico dentro de un mismo repintado —nadie escribe
// en la cartera a mitad de una función síncrona— así que se calcula una
// vez y se reparte.
//
// CADUCA POR PARTIDA DOBLE, a propósito: por ficha (se invalida al
// empezar cada repintado y al ingerir datos) y por tiempo (250ms). Lo
// segundo es la red: si algún camino olvidara invalidar, lo peor que
// puede pasar es un cuarto de segundo de desfase, no una lista
// congelada mientras Firebase manda clientes nuevos.
let _smsFicha = 0;
let _smsFichaCache = null;
let _smsFichaSello = 0;

function _smsInvalidar(){ _smsFicha++; _smsFichaCache = null; }

function _smsPendientesHoy(){
  const ahora = Date.now();
  if(_smsFichaCache && _smsFichaCache.ficha === _smsFicha && (ahora - _smsFichaSello) < 250){
    return _smsFichaCache.lista;
  }
  const lista = _smsPendientesHoyCalcular();
  _smsFichaCache = {ficha:_smsFicha, lista};
  _smsFichaSello = ahora;
  return lista;
}

function _smsPendientesHoyCalcular(){
  const ahora=new Date();
  const dowHoy=ahora.getDay();
  const DIAS_MAP={'Domingo':0,'Lunes':1,'Martes':2,'Miércoles':3,'Jueves':4,'Viernes':5,'Sábado':6};
  const fechaHoyStr=ahora.toLocaleDateString('es-MX');
  function cobradoHoy(c){
    const hist=window.getHist(c);
    return hist.some(h=>h.fecha===fechaHoyStr);
  }
  const lista=window.getList();

  // RUTA DE HOY primero y aparte, igual que en Hoy: `ordenRuta` es la
  // ruta que el banco armó para HOY (la pone quien procesa el
  // AdnPock7, nunca la app) y manda por encima del calendario semanal.
  // Antes esto pasaba por el mismo filtro de `diaPago` que un convenio,
  // y un cliente de ruta "no tiene calendario de cuotas" (diccionario
  // de datos): ese campo no es su costumbre de pago, así que casi
  // nunca coincidía con hoy y la ruta salía vacía aquí aunque el
  // mosaico de Hoy sí la mostrara completa.
  const rutas=lista.filter(c=>c.ordenRuta!=null&&!cobradoHoy(c))
    .sort((a,b)=>(a.ordenRuta||0)-(b.ordenRuta||0))
    .map(c=>({...c,_smsOrigen:'ruta'}));
  const enRutaHoy=new Set(rutas.map(c=>c._k));

  // El resto: calendario semanal de siempre. Que ya haya salido por la
  // ruta de hoy lo saca de aquí para no mandarlo dos veces.
  const clientesHoy=lista.filter(c=>{
    if(enRutaHoy.has(c._k)) return false;
    const e=window.estadoCliente(c);
    if(e==='liquidado'||e==='ruta') return false;
    return DIAS_MAP[c.diaPago]===dowHoy;
  });

  // El !cobradoHoy: a quien te pagó en la mano esta mañana no se le
  // manda "tiene un pago pendiente" tres horas después.
  const pendientes=clientesHoy.filter(c=>!cobradoHoy(c)).map(c=>({...c,_smsOrigen:'pendiente'}));

  return [...pendientes, ...rutas];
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

  _smsFiltroZonas = []; // arranca en "todas las zonas" cada vez que se abre el panel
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

window.smsSetFiltroZona = function(v){ _smsFiltroZonas = v ? [v] : []; _smsRenderLista(); };

// Aislada de renderSmsPanel para poder repintar solo la lista al cambiar de zona, sin
// re-disparar la restauración de avance ni el resto de chips/estado del panel.
function _smsRenderLista(){
  // Misma función que el panel nativo. Tener dos copias del "qué se ve"
  // fue exactamente lo que produjo el fallo que reportó García.
  const lista = _smsVisibles();
  const cont = document.getElementById('sms-lista-clientes');
  const empty = document.getElementById('sms-empty');

  if(lista.length===0){
    cont.innerHTML='';
    empty.style.display='block';
    empty.textContent = _smsFiltroZonas.length ? 'Ningún cliente pendiente de hoy en esa zona.' : 'No hay clientes pendientes de cobro hoy.';
  } else {
    empty.style.display='none';
    const ORIGEN_LABEL={pendiente:'📋 Hoy', ruta:'🏍️ Ruta'};
    const ORIGEN_COLOR={pendiente:'var(--muted)', ruta:'var(--blue)'};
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
  // ── EL CHIP DE EXTENSION SE RETIRA DE LA TANDA (v316) ─────────────
  // Medido con variedad-real: movia el 0% del prompt en los cuatro
  // valores de etapa. Con extensionEfectivaIA la notificacion tiene piso
  // y el resto techo, asi que las tres bandas dan el mismo texto.
  //
  // Es el mismo caso que el chip de objetivo en la v312: pintado, se
  // guarda, se restaura, y no hace nada. Un chip inerte no es neutro —
  // ensena que las perillas de esta pantalla no sirven.
  //
  // _smsExtension SIGUE VIVO y se sigue guardando: es lo que devuelve el
  // chip en una linea el dia que BANDA_MAX_CHAT_IA deje de ser 'corto'.
  const ex=document.getElementById('sms-ia-extension-chips');
  if(ex) ex.innerHTML = '';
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
  // ── EL PISO DE LA NOTIFICACION SOLO ESTABA EN EL SERVIDOR ────────
  // armarSms sube la extension a 'detallado' cuando la etapa es
  // notificacion: su formato obligatorio (titulo, "C. Nombre", "Presente.",
  // firma) ya gasta cuatro renglones antes de decir nada. Aqui no estaba,
  // asi que Notificacion + Corto salia distinta segun contestara Netlify o
  // el telefono. Misma pantalla, dos mensajes.
  // Piso y techo en un solo sitio: extensionEfectivaIA en ia-nucleo.js.
  // El piso de la notificacion vivia aqui y en armar-prompt.mjs por
  // separado; el techo del chat (v316) habria sido una tercera copia.
  const _extPedida = extensionEfectivaIA(_smsEtapa, _smsExtension);
  const extObj=EXTENSIONES_IA.find(e=>e.v===_extPedida) || EXTENSIONES_IA[0];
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

  // v386: 'notificacion'/'ultima' ahora escalonan por días de atraso (ver
  // ia-nucleo.js). El Centro de Envío es tanda: no hay campo donde el
  // gestor teclee el atraso de cada quien, así que la única fuente es
  // c.diasAtraso —lo que trajo la importación del Sistema/PAX—. Antes
  // este dato se guardaba al importar y no lo leía nadie más: quedaba
  // capturado y muerto. 'seguimiento' se excluye porque esa situación no
  // afirma el impago, mismo criterio que ya usan la ficha y Directos.
  const _diasAtrasoTanda = (_smsEtapa!=='seguimiento' && Number(c.diasAtraso)>0)
    ? Math.round(Number(c.diasAtraso)) : 0;
  const bloqueConsecuencias = obtenerConsecuenciasIA(_smsEtapa, _diasAtrasoTanda);
  // ── v357: ESTA LLAMADA IBA SIN PERFIL ────────────────────────────
  // Sin perfil, obtenerArgumentosIA cae a su rama legacy: devuelve los
  // CINCO grupos en orden fijo y el primero es el del moratorio. La
  // v353 sorteó esa bolsa para la ficha y esta llamada se quedó atrás,
  // así que en el Centro de envío el moratorio salía en el 100%.
  // Es el mismo perfil que ya calcula la app para el resto del panel.
  const bloqueArgumentos = obtenerArgumentosIA(null, (window.calidadPago ? window.calidadPago(c) : null), '', false, []);
  // Mismo criterio que la ficha: con extensión larga, ejemplo largo. El
  // Centro de envío usaba siempre el corto y por eso "detallado" no se
  // notaba tampoco aquí.
  // Tercer argumento: sin el, el ejemplo se sorteaba a ciegas y podia
  // ensenar siete parrafos para un mensaje de dos. El servidor si lo pasa.
  const bloqueFewShot = obtenerEjemploFewShotIA(_smsEtapa, _extPedida==='detallado', extensionInstr);
  // Mismo _diasAtrasoTanda de arriba, ahora hacia [DATOS_CLIENTE]: las
  // otras dos pantallas (ficha, Directos) ya mandaban el atraso al bloque
  // de datos desde antes; en la tanda faltaba, así que la notificación
  // formal enviada en lote nunca decía desde cuándo, aunque el dato
  // existiera en la cartera importada.
  const bloqueDatos = construirBloqueDatosIA(c, cuotaNum, saldoNum, '', nombreGestor, incluirMonto, _diasAtrasoTanda, 'dias');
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
  let _srvSys='', _srvUser='';   // los prompts reales, si contesto el servidor
  try{
    const ctrl=new AbortController();
    const reloj=setTimeout(()=>ctrl.abort(), 12000);
    let js;
    try{
      const resS=await fetch(ARMAR_PROMPT_URL, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
        body: JSON.stringify({
          tipo:'sms',
          cliente: c,
          opciones:{ etapa:_smsEtapa, tono:_smsTono, extension:_smsExtension,
                     nombreGestor, firmaTel:firmaTelLinea }
        })
      });
      js=await resS.json();
    } finally {
      clearTimeout(reloj);   // en finally: si el fetch revienta, el temporizador quedaba vivo
    }
    if(js && js.gemini && !js.gemini.error){
      data=js.gemini; viaServidor=true;
      // La segunda vuelta corrige contra el prompt que escribio el texto,
      // no contra el que armo el telefono. Ver la nota en ia-mensajes.js.
      if(typeof js.systemPrompt==='string' && js.systemPrompt) _srvSys=js.systemPrompt;
      if(typeof js.userPrompt==='string' && js.userPrompt) _srvUser=js.userPrompt;
    }
    else if(js && js.gemini && js.gemini.error) lastErr=js.gemini.error;
    else if(js && js.error) lastErr=js.error;
  }catch(e){
    lastErr={message:'servidor: '+String((e && e.message) || e)};
  }

  const MODELOS=MODELOS_REDACCION;
  for(const modelo of (data ? [] : MODELOS)){
    try{
      const genCfg = configGeneracionIA('sms', modelo);
      // ═══ RELOJ, QUE ANTES NO ESTABA ═══
      // La llamada al servidor sí tenía tope de 12 s; estas dos NO tenían
      // ninguno. Y son justo las que se usan cuando el servidor ya falló,
      // o sea cuando la red ya está mal: un socket colgado en LTE se
      // queda esperando minutos, y como el bucle las espera con await,
      // TODA la tanda se detenía en ese cliente. Eso es "llega un punto
      // en que deja de generar": no se acabó nada, se quedó esperando.
      const ctrlM=new AbortController();
      const relojM=setTimeout(()=>ctrlM.abort(), 20000);
      let json;
      try{
        const res=await fetch(
          GEMINI_PROXY_URL,
          {method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrlM.signal,
           body:JSON.stringify({modelo, systemInstruction:{parts:[{text:systemPrompt}]}, contents:[{parts:[{text:userPrompt}]}], generationConfig:genCfg})}
        );
        json=await res.json();
      } finally {
        clearTimeout(relojM);
      }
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
                                     cifrasEsperadas:cifrasAutorizadasIA(saldoNum, cuotaNum, c && c.numCliente,
                                                                          c && c.pagosRealizados, c && c.numeroPagos)}, (bloqueCorreccion) =>
    segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:[{parts:[{text:(_srvUser||userPrompt)}]}],
                     genCfg:configGeneracionIA('sms', MODELOS_REDACCION[0]),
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
  // Este es el camino HTML puro (navegador, sin pantallas nativas): ahí
  // alert() sí se ve. En modo nativo se usa _ajRepintarPanel, que es la
  // ruta de arriba.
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
// la cola viva. Así, si el gestor marca o desmarca a alguien a mano, el flujo se reacomoda solo.
//
// Los que necesitan revisión se SALTAN, no bloquean: esperan en su propio
// grupo con la insignia roja y vuelven a la fila en cuanto se corrigen. Si
// el gestor nunca los toca, simplemente no salen — que es lo correcto — y
// el contador "Enviados X de Y" nunca llega a Y, así que se nota.
function _smsProximo(excluir){
  return _smsEnCola().find(k => k!==excluir && !_smsEnviados.has(k) && !_smsNecesitaRevision(k)) || null;
}

function _smsActualizarBotonEnvio(){
  const btn=document.getElementById('sms-enviar-btn');
  const cont=document.getElementById('sms-envio-contador');
  if(!btn) return;
  const cola=_smsEnCola();
  const total=cola.length;
  const hechos=cola.filter(k=>_smsEnviados.has(k)).length;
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
  // Mismo bloqueo que en el camino nativo: un mensaje marcado por el
  // guardrail no sale tal cual.
  if(_smsNecesitaRevision(k)){
    if(resumen){ resumen.style.color='var(--red)';
      resumen.textContent=`⛔ El mensaje de ${c?.nombre||'ese cliente'} está marcado para revisar. Corrígelo y borra la marca del inicio, o márcalo a mano para saltarlo.`; }
    return;
  }
  _smsAbiertoK=k;
  _smsGuardarProgreso();
  _smsRenderPreview();
  _smsActualizarBotonEnvio();
  if(resumen){ resumen.style.color='var(--muted)'; resumen.textContent=`Se abrió WhatsApp de ${c.nombre}. Cuando vuelvas, toca el botón para marcarlo y seguir.`; }
  // ── window.open ABRE UNA PESTANA DENTRO DEL WEBVIEW ──────────────
  // Es el fallo que ya obligo a existir a abrirWhatsAppTexto: en modo
  // nativo window.open no saca nada a la pantalla, abre una pestana
  // invisible dentro del propio WebView y se queda ahi. La ficha, Directos
  // y negociacion ya pasaban por el puente; la tanda —la que mas mensajes
  // manda— seguia con window.open. Y de paso hereda el aviso de horario.
  window.abrirWhatsAppTexto(tel, _smsMensajes[k]||'');
};

window.smsReiniciarEnvio = async function(){
  if(!(await window._confirmar('¿Reiniciar el avance de envío de hoy? Los mensajes generados se conservan; solo se desmarcan los enviados.'))) return;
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

const _SMS_ORIGEN_ETIQUETA = {pendiente:'Hoy', ruta:'Ruta'};

// La plantilla en modo nativo no puede leerse de un <textarea>: vive
// aquí y viaja en valoresJson como cualquier otro campo del esquema.
let _smsPlantillaNat = '';

function _smsPlug(){
  return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AjustesSheetPlugin;
}

/**
 * Los que se ven ahora mismo, con el filtro de zonas aplicado.
 *
 * MULTI-SELECCIÓN: el gestor casi nunca trabaja una sola colonia — son
 * las dos o tres que quedan cerca. Sin filtro = todas.
 *
 * Y filtrar es una forma de MIRAR, no de sacar a nadie del día: esto
 * acorta la lista de elegir, nunca la cola de envío. Ver _smsEnCola().
 */
function _smsVisibles(){
  const todos = _smsPendientesHoy();
  if(!_smsFiltroZonas.length) return todos;
  return todos.filter(c => _smsFiltroZonas.indexOf(_smsZonaEfectiva(c)) >= 0);
}

/** Catálogo de colonias con cuántos pendientes trae cada una. Es el dato
 *  con el que se elige: "Framboyanes" sin saber si son 2 o 15 no es
 *  elegir, es adivinar. */
function _smsCatalogoZonas(){
  const cuenta = {};
  for(const c of _smsPendientesHoy()){
    const z = _smsZonaEfectiva(c);
    cuenta[z] = (cuenta[z] || 0) + 1;
  }
  const nombres = Object.keys(cuenta).filter(z=>z!==SMS_SIN_ZONA&&z!==SMS_RUTA_HOY)
                    .sort((a,b)=>a.localeCompare(b,'es'));
  const lista = [];
  if(cuenta[SMS_RUTA_HOY]) lista.push({v:SMS_RUTA_HOY, l:'Ruta de hoy', n:cuenta[SMS_RUTA_HOY]});
  if(cuenta[SMS_SIN_ZONA]) lista.push({v:SMS_SIN_ZONA, l:'Sin zona', n:cuenta[SMS_SIN_ZONA]});
  for(const z of nombres) lista.push({v:z, l:z, n:cuenta[z]});
  return lista;
}

/**
 * LA COLA DE ENVÍO DE VERDAD.
 *
 * `_smsOrden` se fija al generar y no se vuelve a tocar. Eso deja
 * clientes FANTASMA: los que salieron de la jornada después de generar
 * —porque los cobraste en la calle, porque los desmarcaste, porque
 * cambiaron de día— ya no se pintan, así que su tarjeta nunca vuelve
 * marcada y se quedaban al frente de la cola para siempre. El botón
 * decía "Enviar a Fulano", abría su WhatsApp, y al siguiente toque
 * volvía a él: un bucle del que no se salía ni reiniciando el avance.
 *
 * `_smsOrden` pasa a ser solo el ORDEN. Quién sigue en la cola se
 * decide aquí, contra la jornada de este momento.
 *
 * SIN filtro de zona a propósito: filtrar es una forma de mirar, no de
 * sacar a nadie del día. La cola sigue completa aunque estés viendo una
 * sola colonia.
 */
function _smsEnCola(){
  const vivos = new Set(_smsPendientesHoy().map(c=>c._k));
  return _smsOrden.filter(k => vivos.has(k) && _smsSeleccion.has(k) && _smsMensajes[k]);
}

/**
 * Mensajes que el guardrail marcó (cifra no autorizada, corte por
 * tokens). La marca va dentro del propio texto porque en tanda no hay
 * dónde ponerla, pero eso significaba que se podía mandar tal cual: el
 * cliente recibía un WhatsApp que empezaba con "⛔ [REVISAR — …]".
 *
 * Se deriva del texto y no se guarda en `_smsEstado`: así, en cuanto el
 * gestor corrige la tarjeta y borra la marca, la tarjeta se libera sola.
 */
const _SMS_MARCA_REVISAR = /^\s*(⛔\s*\[REVISAR|⚠️\s*\[CORTADO)/;
function _smsNecesitaRevision(k){ return _SMS_MARCA_REVISAR.test(_smsMensajes[k] || ''); }

/** Orden de envío canónico: el mismo del listado de hoy, no el de selección. */
/**
 * El orden de trabajo: los que SE VEN, en el orden en que se ven.
 *
 * ═══ POR QUÉ IMPORTA QUE SEA _smsVisibles ═══
 * Antes devolvía _smsPendientesHoy() — TODOS los de hoy, ignorando el
 * filtro de zona. Pero _smsIngerir() solo limpia la selección de los
 * VISIBLES, porque son los únicos cuyas casillas viajan de vuelta.
 *
 * Dos listas distintas para la misma cosa, y de ahí salía el fallo que
 * reportó García: con "Todos" coinciden —se marca la lista entera— pero
 * marcando unos pocos con un filtro puesto, no. La selección arrastraba
 * clientes de otras zonas que él no veía, y perdía los suyos al cambiar
 * de zona.
 *
 * Una sola lista manda: la que el gestor tiene delante.
 */
function _smsOrdenListado(){ return _smsVisibles().map(c=>c._k); }

/**
 * LOS QUE NECESITAN TU MANO. Van aparte y siempre arriba: no entran en
 * la cola por sí solos y, si no se pintaran, serían invisibles para
 * siempre.
 *
 * Dos casos distintos con la misma salida:
 *  · falló la generación (no hay texto) — hay que escribirlo a mano
 *  · el guardrail lo marcó — hay que corregirlo antes de que salga
 *
 * En cuanto el gestor escribe el texto o borra la marca, la tarjeta sale
 * de aquí sola y entra en la cola.
 */
function _smsClavesRevisar(){
  return _smsPendientesHoy().map(c=>c._k)
    .filter(k => _smsSeleccion.has(k) && !_smsEnviados.has(k) &&
                 (_smsEstado[k] === 'error' || _smsNecesitaRevision(k)));
}

/** El que sigue y los próximos tres. Lo enviado no se pinta: se cuenta. */
function _smsClavesVentana(){
  const aparte = new Set(_smsClavesRevisar());
  return _smsEnCola()
    .filter(k => !_smsEnviados.has(k) && !aparte.has(k))
    .slice(0, SMS_VENTANA);
}

/** Las cifras que sustituyen a las tarjetas que ya no se pintan. */
function _smsResumen(){
  const cola = _smsEnCola();
  return {
    enviados: cola.filter(k=>_smsEnviados.has(k)).length,
    total: cola.length,
    revisar: _smsClavesRevisar().length
  };
}

/** Una tarjeta de la vista previa, con su estado ya resuelto. */
function _smsTarjeta(k){
  const c = window.DB[k] || {};
  const enviado = _smsEnviados.has(k);
  const error = _smsEstado[k] === 'error';
  // La marca del guardrail salía SOLO dentro del texto, y la insignia
  // decía "Pendiente" igual que un mensaje limpio: había que leer el
  // cuerpo para enterarse. Se pinta con el estado 'error' porque es el
  // que Kotlin ya tiñe de rojo — cero cambios nativos, un ciclo menos.
  const revisar = !enviado && !error && _smsNecesitaRevision(k);
  const actual = _smsAbiertoK === k && !enviado;
  return {
    v:k,
    l:c.nombre || '(sin nombre)',
    sub:c.telefono || 'sin teléfono',
    texto:_smsMensajes[k] || '',
    estado: enviado ? 'enviado' : (error || revisar) ? 'error' : actual ? 'actual' : 'pendiente',
    insignia: enviado ? 'Enviado'
            : error ? 'Falló — escríbelo tú'
            : revisar ? 'Revisar antes de enviar'
            : actual ? 'WhatsApp abierto'
            : 'Pendiente'
  };
}

// ── Lo capturado en pantalla, de vuelta al estado ────────────────
// Cada evento de la Activity trae valoresJson con TODO lo que hay en
// pantalla en ese momento. Ingerirlo antes de actuar es lo que permite
// que el panel se repinte completo sin perder una corrección que el
// gestor acabara de escribir a mano en una tarjeta.
function _smsIngerir(v){
  if(!v || typeof v!=='object') return;
  _smsInvalidar();   // llegan datos nuevos: la foto anterior ya no vale

  // El orden importa: las casillas que llegan corresponden a la lista
  // que estaba pintada con el filtro ANTERIOR. Si se aplicara primero
  // la zona nueva, se borrarían las selecciones de la zona anterior.
  if(Array.isArray(v.clientes)){
    for(const c of _smsVisibles()) _smsSeleccion.delete(c._k);
    for(const k of v.clientes) _smsSeleccion.add(k);
  }
  if(typeof v.fuente === 'string' && v.fuente)       _smsFuente = v.fuente;
  if(typeof v.etapa === 'string' && v.etapa)         _smsEtapa = v.etapa;
  if(typeof v.tono === 'string' && v.tono)           _smsTono = v.tono;
  if(typeof v.extension === 'string' && v.extension) _smsExtension = v.extension;
  if(typeof v.plantilla === 'string') _smsPlantillaNat = v.plantilla;

  // ═══ POR QUÉ SE RECONCILIA Y NO SE REEMPLAZA ═══
  //
  // ANTES: `_smsEnviados = new Set(v.previaEnviados)`. Pero previaEnviados
  // solo trae las casillas de las tarjetas PINTADAS. Con un filtro puesto,
  // cualquier toque borraba del disco el avance de todas las demás zonas:
  // la cola retrocedía y el botón volvía a ofrecer clientes que ya habían
  // recibido su mensaje.
  //
  // Es el mismo fallo de "dos listas para la misma cosa" que ya se
  // corrigió arriba para la selección, que sí borra solo lo visible antes
  // de volver a poner. A los enviados nunca le llegó ese trato.
  //
  // Y ahora importa el doble: desde que la vista previa se acota a una
  // ventana, lo pintado es SIEMPRE un puñado de la cola. Reemplazar el
  // conjunto entero borraría todo lo demás en el primer toque.
  //
  // Las claves de cada grupo SON las tarjetas que estaban en pantalla
  // (Kotlin manda textos y casillas juntos, ver mensajes() en
  // AjustesCampos.kt), así que sirven de ancla exacta: dentro de ellas
  // manda lo que llegó; fuera, no se toca nada.
  for(const [claveTextos, claveEnviados] of [['previa','previaEnviados'], ['revisar','revisarEnviados']]){
    const textos = v[claveTextos];
    if(!textos || typeof textos !== 'object' || Array.isArray(textos)) continue;
    const pintadas = Object.keys(textos);
    for(const k of pintadas){
      const t = String(textos[k] || '');
      _smsMensajes[k] = t;
      // Escribir a mano uno que falló lo devuelve a la cola. Sin esto se
      // quedaba marcado como 'error' para siempre y no llegaba su turno.
      if(t && _smsEstado[k] === 'error') _smsEstado[k] = 'pendiente';
    }
    if(Array.isArray(v[claveEnviados])){
      const marcados = new Set(v[claveEnviados]);
      for(const k of pintadas){
        if(marcados.has(k)) _smsEnviados.add(k); else _smsEnviados.delete(k);
      }
    }
  }

  _smsGuardarProgreso();
}

// ── Etiqueta del botón de envío ──────────────────────────────────
// Misma lógica que _smsActualizarBotonEnvio() del HTML, sin tocar DOM:
// si ya se abrió WhatsApp de alguien y sigue sin marcarse, el próximo
// toque lo marca y avanza.
function _smsBotonEnvio(){
  const cola = _smsEnCola();
  const total = cola.length;
  if(!total) return null;
  const hechos = cola.filter(k=>_smsEnviados.has(k)).length;
  if(_smsAbiertoK && !_smsEnviados.has(_smsAbiertoK)){
    const sig = _smsProximo(_smsAbiertoK);
    return sig
      ? {texto:`Siguiente: ${(window.DB[sig]||{}).nombre||''}`, activo:true, hechos, total}
      : {texto:`Marcar enviado a ${(window.DB[_smsAbiertoK]||{}).nombre||''}`, activo:true, hechos, total};
  }
  const prox = _smsProximo(null);
  if(prox) return {texto:`Enviar a ${(window.DB[prox]||{}).nombre||''}`, activo:true, hechos, total};
  // Nada que mandar, pero puede que sí quede trabajo. Decir "Todos
  // enviados" con dos mensajes esperando corrección sería mentir.
  const faltan = _smsClavesRevisar().length;
  if(faltan) return {texto: faltan===1 ? 'Falta 1 por revisar' : `Faltan ${faltan} por revisar`,
                     activo:false, hechos, total};
  return {texto:'Todos enviados', activo:false, hechos, total};
}

// ── El esquema ───────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════════
// ORDEN DE LA COLA
// ═══════════════════════════════════════════════════════════════════
//
// De mayor a menor monto, y la ruta después, en su propia cola.
//
// POR QUÉ POR MONTO Y NO POR ZONA NI POR ORDEN DE LISTA: mandar
// mensajes no es caminar. Aquí no hay que ahorrar pasos, y lo que se
// gana atendiendo primero al que más debe no se recupera si la tanda se
// corta a media tarde — que se corta, por batería, por señal o porque
// se acabó el día. Si solo van a salir treinta de los cuarenta y tres,
// que sean los treinta que más pesan.
//
// LA RUTA VA APARTE Y AL FINAL porque no tiene cuota que reclamar: su
// mensaje habla de saldo, no de un pago vencido. Mezclarla rompía la
// columna de dinero y hacía que el orden pareciera arbitrario.
function _smsOrdenarCola(claves){
  const dato = k => window.DB[k] || {};
  const cuota = k => Number(dato(k).cuotaSemanal || 0);
  const saldo = k => {
    const c = dato(k);
    return Math.max(0, (Number(c.numeroPagos||0) - Number(c.pagosRealizados||0)) * Number(c.cuotaSemanal||0));
  };
  const esRuta = k => window.estadoCliente(dato(k)) === 'ruta';
  const cobro = claves.filter(k=>!esRuta(k)).sort((a,b)=> cuota(b)-cuota(a) || saldo(b)-saldo(a));
  const ruta  = claves.filter(esRuta).sort((a,b)=> saldo(b)-saldo(a));
  return cobro.concat(ruta);
}

function _smsEsRuta(k){ return window.estadoCliente(window.DB[k] || {}) === 'ruta'; }

/**
 * QUIÉN ESTÁ EN TURNO Y QUÉ DICE SU BOTÓN.
 *
 * No basta con "el primero de la cola". Después de abrir WhatsApp, ese
 * cliente sigue SIN marcar —la app no puede saber si de verdad le diste
 * a enviar allá dentro— así que seguiría siendo el primero, y la tarjeta
 * volvería a decir "Mandar a Kenia" con Kenia ya mandada. El siguiente
 * toque marcaba a Kenia y abría WhatsApp con OTRA persona, mientras el
 * botón seguía diciendo Kenia. Un botón que manda a alguien distinto de
 * lo que dice es lo peor que puede pasar en esta pantalla.
 *
 * Así que el turno lo manda `_smsAbiertoK` mientras esté pendiente de
 * confirmar, y el rótulo dice lo que el toque va a hacer de verdad.
 */
function _smsTurno(){
  const pendienteConfirmar = _smsAbiertoK &&
    !_smsEnviados.has(_smsAbiertoK) &&
    !_smsNecesitaRevision(_smsAbiertoK) &&
    _smsEnCola().indexOf(_smsAbiertoK) >= 0;

  // DOS RÓTULOS, no uno. En la tarjeta el nombre ya está escrito arriba,
  // así que el botón va corto: repetirlo lo parte en tres renglones
  // porque comparte ancho con Guardar. En el relevo el nombre NO se ve
  // —la tarjeta quedó arriba, ése es el punto— así que ahí va completo.
  //
  // Y nada de cortar por el primer espacio: los nombres vienen en dos
  // órdenes en la misma cartera, así que a unos les tocaría el nombre de
  // pila y a otros el apellido. "Mandar a YANEZ" no es un rótulo.
  if(pendienteConfirmar){
    const sig = _smsProximo(_smsAbiertoK);
    const nom = sig ? ((window.DB[sig]||{}).nombre || '') : '';
    return {
      k:_smsAbiertoK, abierto:true, insignia:'WhatsApp abierto',
      texto: 'Ya lo mandé',
      textoLargo: sig ? `Ya lo mandé · sigue ${nom}` : 'Ya lo mandé'
    };
  }
  const k = _smsProximo(null);
  if(!k) return null;
  const c = window.DB[k] || {};
  return {
    k, abierto:false,
    insignia: _smsEsRuta(k) ? 'En turno · Ruta, sin cobro' : 'En turno',
    texto: 'Mandar',
    textoLargo: 'Mandar a ' + (c.nombre || '')
  };
}

function _smsSaldo(k){
  const c = window.DB[k] || {};
  return Math.max(0, (Number(c.numeroPagos||0) - Number(c.pagosRealizados||0)) * Number(c.cuotaSemanal||0));
}

/** El monto que se enseña de un cliente. Ruta no trae cuota: se deja
 *  vacío a propósito y la vista reserva el sitio igual, para que la
 *  columna de dinero no baile. */
function _smsMonto(k){
  return _smsEsRuta(k) ? '' : window.fmt((window.DB[k]||{}).cuotaSemanal || 0);
}

window._smsCamposNativos = function(){
  _smsInvalidar();   // cada repintado parte de datos frescos
  if(_smsEtapaPanel === 'resumen') return _smsCamposResumen();

  const todos = _smsPendientesHoy();
  const lista = _smsVisibles();
  const catalogo = _smsCatalogoZonas();
  const campos = [];

  const elegidos = todos.filter(c=>_smsSeleccion.has(c._k));
  const cola = _smsEnCola();
  const enviados = cola.filter(k=>_smsEnviados.has(k)).length;
  const porRevisar = _smsClavesRevisar();
  const eligiendo = _smsEtapaPanel === 'eligiendo';

  // ── Contador de cabecera ──
  // Eligiendo cuenta lo elegido sobre la cartera del día; mandando,
  // lo enviado sobre lo elegido. Es la misma pregunta —cuánto llevas—
  // en las dos etapas, así que es el mismo control.
  const cN = eligiendo ? elegidos.length : enviados;
  const cT = eligiendo ? todos.length : (elegidos.length || todos.length);
  campos.push({
    tipo:'dato', grande:true,
    valor:String(cN), total:'/'+cT,
    rotulo: eligiendo ? 'Elegidos' : 'Enviados hoy',
    progreso: cT ? cN / cT : 0,
    progresoTono: eligiendo ? 'primario' : 'exito',
    accion: eligiendo ? '' : 'smsVerEnviados',
    accionTexto: eligiendo ? '' : (_smsEnviadosAbierto ? 'Cerrar ▴' : 'Ver ▾')
  });

  // Desplegable de enviados, con la hora. Va pegado al contador porque
  // es su detalle, no una sección aparte.
  if(!eligiendo && _smsEnviadosAbierto){
    const hechas = cola.filter(k=>_smsEnviados.has(k)).slice().reverse();
    campos.push({tipo:'filas', etiqueta:'Enviados hoy', conDerecha:true,
      vacio:'Todavía no mandas ninguno.',
      filas: hechas.map(k=>({
        titulo:(window.DB[k]||{}).nombre || '(sin nombre)',
        sub:_smsHoras[k] || '',
        derecha:_smsMonto(k) || '—'
      }))});
    campos.push({tipo:'boton', clave:'smsVerResumen', texto:'Resumen del día',
      estilo:'secundario'});
  }

  if(eligiendo){
    // ── Filtro de zonas ──
    if(catalogo.length > 1){
      campos.push({tipo:'zonas', etiqueta:'Zonas', accion:'smsZonas',
        opciones:catalogo, valor:_smsFiltroZonas,
        resumen: _smsFiltroZonas.length
          ? (_smsFiltroZonas.length === 1
              ? (_smsFiltroZonas[0] === SMS_RUTA_HOY ? 'Ruta de hoy' : _smsFiltroZonas[0] === SMS_SIN_ZONA ? 'Sin zona' : _smsFiltroZonas[0])
              : _smsFiltroZonas.length + ' zonas')
          : 'Todas'});
    }

    // ── La lista ──
    campos.push({tipo:'casillas', clave:'clientes', etiqueta:'Pendientes',
      vacio: _smsFiltroZonas.length
        ? 'Ningún pendiente de hoy en esas zonas.'
        : 'No hay clientes pendientes de cobro hoy.',
      items: lista.map(c=>({
        v:c._k,
        l:c.nombre || '(sin nombre)',
        sub:(c._smsOrigen === 'ruta' ? 'RUTA · ' : 'Hoy · ') + (c.zona || 'Sin zona'),
        subTono: c._smsOrigen === 'ruta' ? 'info' : 'apagado',
        monto:_smsMonto(c._k),
        marcado:_smsSeleccion.has(c._k)
      }))});

    if(lista.length){
      // ── Acordeones ──
      // Cuatro filas de chips permanentes eran cuatro renglones que solo
      // se tocan una vez al día. Plegadas son dos, y lo elegido se lee
      // sin abrirlas.
      campos.push({tipo:'boton', clave:'smsQuien', estilo:'secundario',
        texto:'Quién escribe · ' + (_smsFuente === 'ia' ? 'IA' : 'Plantilla') +
              (_smsQuienAbierto ? '  ▴' : '  ▾')});
      if(_smsQuienAbierto){
        campos.push({tipo:'opciones', clave:'fuente', accion:'smsFuente',
          valor:_smsFuente,
          opciones:[{v:'ia', l:'Generar con IA'}, {v:'plantilla', l:'Usar plantilla'}]});
        if(_smsFuente === 'plantilla'){
          campos.push({tipo:'texto', clave:'plantilla', etiqueta:'Plantilla',
            ayuda:'Toca una variable para insertarla.',
            pista:'Hola {nombre}, tu pago de {cuota}…',
            lineas:4, valor:_smsPlantillaNat,
            // SIN llaves: el chip de Kotlin ya inserta "{$nombre}". Con
            // llaves aquí quedaba "{{nombre}}", y _smsAplicarPlantilla
            // sustituye la de dentro y deja "{Ana Ramírez}" — con las
            // llaves puestas, en el WhatsApp del cliente.
            variables:(window.VAR_CHIPS||[]).map(x=>({v:x.v, l:x.l}))});
        }
      }

      if(_smsFuente === 'ia'){
        const et = (SMS_ETAPAS.find(o=>o.v===_smsEtapa)||{}).l || '';
        const to = (SMS_TONOS.find(o=>o.v===_smsTono)||{}).l || '';
        campos.push({tipo:'boton', clave:'smsComo', estilo:'secundario',
          texto:'Cómo suena · ' + [et,to].join(' · ') + (_smsComoAbierto ? '  ▴' : '  ▾')});
        if(_smsComoAbierto){
          campos.push({tipo:'opciones', clave:'etapa', etiqueta:'Etapa', accion:'smsEtapa',
            valor:_smsEtapa, opciones:SMS_ETAPAS});
          campos.push({tipo:'opciones', clave:'tono', etiqueta:'Tono', accion:'smsTono',
            valor:_smsTono, opciones:SMS_TONOS});
          // Extension retirada aqui por el mismo motivo que el chip web.
        }
      }

      const faltan = elegidos.filter(c=>!_smsMensajes[c._k]).length;
      if(elegidos.length){
        campos.push({tipo:'boton', clave:'smsGenerar', estilo:'primario',
          texto: faltan && faltan < elegidos.length
            ? `Generar los ${faltan} que faltan`
            : `Generar ${elegidos.length} ` + (elegidos.length===1 ? 'mensaje' : 'mensajes')});
      }
      if(cola.length){
        campos.push({tipo:'boton', clave:'smsVolverAMandar', estilo:'secundario',
          texto:'Volver a mandar'});
      }
    }
    return campos;
  }

  // ═══ MANDANDO ═══
  campos.push({tipo:'dato', etiqueta:'Clientes elegidos',
    valor: elegidos.length + ' de ' + todos.length});

  // ── Tanda a medias ──
  // No estaba en la maqueta porque en la maqueta la generación nunca se
  // corta. En campo sí: se cortó, y costó la v234. Si quedan elegidos sin
  // mensaje, el botón para seguir vive AQUÍ, a un toque — no obligando a
  // volver a la lista de 43 renglones para llegar al mismo sitio.
  const sinMensaje = elegidos.filter(c=>!_smsMensajes[c._k]).length;
  if(sinMensaje){
    campos.push({tipo:'dato', etiqueta:'Sin mensaje todavía', valor:String(sinMensaje)});
    campos.push({tipo:'boton', clave:'smsGenerar', estilo:'primario',
      texto: sinMensaje===1 ? 'Generar el que falta' : `Generar los ${sinMensaje} que faltan`});
  }

  campos.push({tipo:'boton', clave:'smsAbrirLista', texto:'Cambiar la selección',
    estilo:'secundario'});

  const turno = _smsTurno();

  if(turno){
    const c = window.DB[turno.k] || {};
    const ruta = _smsEsRuta(turno.k);
    campos.push({tipo:'mensajes', clave:'previa', accionMarcar:'smsMarcar',
      items:[{
        v:turno.k,
        l:c.nombre || '(sin nombre)',
        sub:(c.telefono || 'sin teléfono') + ' · ' + (c.zona || 'Sin zona'),
        texto:_smsMensajes[turno.k] || '',
        estado: turno.abierto ? 'actual' : (ruta ? 'pendiente' : 'actual'),
        insignia: turno.insignia,
        monto: ruta ? '' : _smsMonto(turno.k),
        montoTono:'primario',
        // Guardar y Mandar siempre juntos, como quedó decidido: la caja
        // de texto es editable en sitio y no hay un "modo corrección"
        // que entrar y salir. Mandar guarda lo escrito porque el texto
        // viaja dentro del mismo evento.
        acciones:[
          {clave:'smsGuardar', texto:'Guardar', estilo:'secundario'},
          {clave:'smsEnviar',  texto:turno.texto, estilo:'primario'}
        ],
        pie:'Mandar guarda lo escrito'
      }]});
    // El relevo es el MISMO botón, repetido donde está el pulgar. Su
    // rótulo sale del mismo sitio: si dijera otra cosa serían dos botones
    // distintos que hacen lo mismo, que es peor que no tener el segundo.
    campos.push({tipo:'relevo', clave:'smsEnviar', desde:230, texto:turno.textoLargo});
  }

  // ── Los que necesitan tu mano, fuera de la cola ──
  if(porRevisar.length){
    campos.push({tipo:'mensajes', clave:'revisar', accionMarcar:'smsMarcar',
      etiqueta:'Necesita tu mano',
      ayuda: porRevisar.length > SMS_REVISAR_MAX
        ? `${porRevisar.length} en total. Se muestran ${SMS_REVISAR_MAX}.`
        : '',
      items: porRevisar.slice(0, SMS_REVISAR_MAX).map(k=>{
        const c = window.DB[k] || {};
        return {
          v:k, l:c.nombre || '(sin nombre)',
          sub:(c.telefono || 'sin teléfono') + ' · ' + (c.zona || 'Sin zona'),
          texto:_smsMensajes[k] || '', estado:'error',
          insignia: _smsEstado[k] === 'error' ? 'Falló — escríbelo tú' : 'Revisar antes de enviar',
          monto:_smsMonto(k), montoTono:'peligro',
          acciones:[{clave:'smsGuardar', texto:'Guardar', estilo:'primario'}],
          pie:'Al quedar bien vuelve al final de la cola'
        };
      })});
  }

  // ── La cola, en renglones ──
  const resto = cola.filter(k=>!_smsEnviados.has(k) && k !== (turno && turno.k) &&
                               porRevisar.indexOf(k) < 0);
  const cobro = resto.filter(k=>!_smsEsRuta(k));
  const ruta  = resto.filter(_smsEsRuta);

  if(cobro.length){
    campos.push({tipo:'filas', conDerecha:true,
      etiqueta:'Siguientes · ' + cobro.length,
      filas: cobro.slice(0, SMS_VENTANA).map(k=>{
        const c = window.DB[k] || {};
        return {titulo:c.nombre || '(sin nombre)',
                sub:'Hoy · ' + (c.zona || 'Sin zona'),
                derecha:_smsMonto(k)};
      })});
    if(cobro.length > SMS_VENTANA){
      campos.push({tipo:'dato', etiqueta:'En la cola',
        valor:(cobro.length - SMS_VENTANA) + ' más'});
    }
  }

  if(ruta.length){
    campos.push({tipo:'filas', conDerecha:true,
      etiqueta:'Ruta de hoy · ' + ruta.length,
      ayuda:'Sin monto de cuota: el mensaje habla del saldo.',
      filas: ruta.slice(0, SMS_VENTANA).map(k=>{
        const c = window.DB[k] || {};
        return {titulo:c.nombre || '(sin nombre)',
                sub:(c.zona || 'Sin zona') + ' · saldo ' + window.fmt(_smsSaldo(k)),
                derecha:''};
      })});
  }

  if(!turno && !porRevisar.length){
    campos.push({tipo:'boton', clave:'smsVerResumen', estilo:'primario',
      texto:'Ver el resumen del día'});
  }
  campos.push({tipo:'boton', clave:'smsReiniciar', texto:'Reiniciar avance de hoy',
    estilo:'secundario',
    confirmar:'¿Reiniciar el avance de envío de hoy?\n\nLos mensajes generados se conservan; solo se desmarcan los que ya enviaste.'});

  return campos;
};

/**
 * RESUMEN DEL DÍA. No es una pantalla nueva: es otro esquema del mismo
 * panel genérico, así que no costó una línea de Kotlin.
 *
 * Lo que NO trae, a propósito: nada de "vas al 40% de la jornada" ni de
 * ritmo contra una recta de horas. Ese cartel ya existió, se equivocaba
 * sobre algo que el gestor sabe mejor que la app, y se retiró en la
 * v178. Aquí se cuenta lo que pasó, no se califica.
 */
function _smsCamposResumen(){
  const cola = _smsEnCola();
  const hechas = cola.filter(k=>_smsEnviados.has(k));
  const porRevisar = _smsClavesRevisar();
  const zonas = new Set(hechas.map(k=>(window.DB[k]||{}).zona || 'Sin zona'));
  const horas = hechas.map(k=>_smsHoras[k]).filter(Boolean).sort();
  const campos = [];

  campos.push({tipo:'dato', grande:true, valor:String(hechas.length),
    total:'/'+cola.length, rotulo:'Mensajes enviados',
    progreso: cola.length ? hechas.length/cola.length : 0, progresoTono:'exito'});

  if(horas.length > 1){
    campos.push({tipo:'dato', etiqueta:'Del primero al último',
      valor:horas[0] + '–' + horas[horas.length-1]});
  }
  campos.push({tipo:'dato', etiqueta:'Zonas alcanzadas',
    valor:zonas.size + ' de ' + _smsCatalogoZonas().length});
  campos.push({tipo:'dato', etiqueta:'Sin mandar',
    valor:String(cola.length - hechas.length)});

  if(porRevisar.length){
    campos.push({tipo:'filas', etiqueta:'Quedaron por revisar',
      filas: porRevisar.map(k=>({
        titulo:(window.DB[k]||{}).nombre || '(sin nombre)',
        sub: _smsEstado[k] === 'error' ? 'Falló la generación' : 'Marcado por el revisor'
      }))});
  }

  campos.push({tipo:'boton', clave:'smsCerrarResumen', estilo:'primario',
    texto: hechas.length < cola.length ? 'Seguir mandando' : 'Volver'});
  return campos;
}


/** Estado inicial al abrir el panel: mismo arranque que renderSmsPanel,
 *  sin la parte que pinta el HTML. */
window._smsPrepararNativo = function(){
  // Cualquier tanda anterior queda invalidada: si el gestor cerró el
  // panel a media generación, ese bucle se detiene en su próxima vuelta
  // en vez de seguir escribiendo debajo de un estado ya reiniciado.
  _smsTandaId++;
  _smsGenerando = false;

  // _smsCargarProgreso PISA el estado de memoria con lo que haya en
  // disco. Si la tanda anterior se cortó antes de guardar, en disco no
  // había mensajes y aquí se borraba la selección de 119 clientes que
  // seguía viva en memoria — de ahí el "Clientes elegidos 0 de 119"
  // mientras el contador seguía cantando. Ahora lo de memoria cuenta
  // como avance igual que lo de disco.
  const habiaEnMemoria = Object.keys(_smsMensajes).length > 0 || _smsSeleccion.size > 0;
  const habiaEnDisco = _smsCargarProgreso();
  const hayProgreso = habiaEnDisco || habiaEnMemoria;

  if(!hayProgreso){
    _smsSeleccion = new Set();
    _smsMensajes = {};
    _smsEstado = {};
    _smsEnviados = new Set();
    _smsOrden = [];
    _smsAbiertoK = null;
  }
  _smsFiltroZonas = [];  // igual que en HTML: abre siempre en "todas"
  // Con avance guardado se vuelve a MANDAR, no a elegir: la lista de
  // selección arranca plegada y el panel abre directo en la cola.
  // Pero si no hay ni un mensaje todavía, se abre a ELEGIR aunque haya
  // selección guardada: sin mensajes no hay nada que mandar.
  // Con mensajes generados se entra a MANDAR, no a elegir: el gestor
  // vuelve al panel a seguir la cola, no a rehacer la selección.
  _smsEtapaPanel = Object.keys(_smsMensajes).length ? 'mandando' : 'eligiendo';
  _smsQuienAbierto = false;
  _smsComoAbierto = false;
  _smsEnviadosAbierto = false;
};

// ── Acciones ─────────────────────────────────────────────────────
window._smsAccionNativa = function(clave, valor, v){
  // Se mira ANTES de ingerir: después, el texto corregido ya entró y no
  // hay forma de saber si esta tarjeta venía del grupo de revisar o era
  // la del cliente en turno. Sin esto, tocar "Guardar" en la tarjeta en
  // turno lo mandaba al final de la cola — castigando al gestor por
  // corregir una coma.
  const veniaEnRevisar = (clave === 'smsGuardar' && valor)
    ? (_smsEstado[valor] === 'error' || _smsNecesitaRevision(valor))
    : false;

  _smsIngerir(v);

  switch(clave){
    // Cambiar zona u origen redibuja: de eso dependen la lista y qué
    // controles tienen sentido debajo.
    case 'smsZona':
    case 'smsFuente':
    case 'smsEtapa':
    case 'smsTono':
    case 'smsExtension':
      window._ajRepintarPanel('', '');
      return;

    case 'smsGenerar':   _smsGenerarNativo(); return;
    case 'smsEnviar':    _smsEnviarNativo();  return;

    // Las zonas llegan como JSON: la hoja nativa manda la lista completa
    // de lo marcado, no un toggle. Así no hay dos ideas de qué está
    // filtrado.
    case 'smsZonas':
      try{ _smsFiltroZonas = JSON.parse(valor || '[]'); }
      catch(e){ _smsFiltroZonas = []; }
      window._ajRepintarPanel('', '');
      return;

    case 'smsQuien':
      _smsQuienAbierto = !_smsQuienAbierto;
      window._ajRepintarPanel('', '');
      return;

    case 'smsComo':
      _smsComoAbierto = !_smsComoAbierto;
      window._ajRepintarPanel('', '');
      return;

    case 'smsVerEnviados':
      _smsEnviadosAbierto = !_smsEnviadosAbierto;
      window._ajRepintarPanel('', '');
      return;

    case 'smsVerResumen':
      _smsEtapaPanel = 'resumen';
      _smsEnviadosAbierto = false;
      window._ajRepintarPanel('', '');
      return;

    case 'smsCerrarResumen':
      // Lo que decide es si QUEDA algo que mandar, no si hay cola: los
      // ya enviados siguen en la cola. Mirando la cola, terminar el día
      // te devolvía a una pantalla cuya única acción era abrir otra vez
      // el resumen.
      _smsEtapaPanel = (_smsProximo(null) || _smsClavesRevisar().length)
        ? 'mandando' : 'eligiendo';
      window._ajRepintarPanel('', '');
      return;

    // GUARDAR. El texto ya entró por _smsIngerir; lo único que queda es
    // decidir dónde cae el cliente. Un marcado que se corrige vuelve al
    // FINAL de la cola, no al frente: ya se le dedicó tiempo, y colarlo
    // delante retrasaría a los que llevan esperando su turno.
    case 'smsGuardar':
      if(veniaEnRevisar && !_smsNecesitaRevision(valor) && _smsMensajes[valor]){
        _smsEstado[valor] = 'pendiente';
        // Al final de la cola, no al frente: ya se le dedicó tiempo, y
        // colarlo delante retrasaría a los que llevan esperando turno.
        _smsOrden = _smsOrden.filter(k=>k!==valor).concat([valor]);
      }
      _smsGuardarProgreso();
      window._ajRepintarPanel('', '');
      return;

    case 'smsAbrirLista':
      _smsEtapaPanel = 'eligiendo';
      window._ajRepintarPanel('', '');
      return;

    case 'smsVolverAMandar':
      _smsEtapaPanel = 'mandando';
      window._ajRepintarPanel('', '');
      return;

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
  // El panel NO se repinta durante la tanda (ver EXTRA_SOLO_MENSAJE), así
  // que el botón sigue vivo y tocable todo el rato. Dos toques eran dos
  // bucles corriendo a la vez, escribiendo los mismos mensajes y gastando
  // el doble de cuota diaria — que es compartida entre todos los gestores.
  // La versión HTML se protegía con btn.disabled; ésta no tenía nada.
  if(_smsGenerando){
    window._ajAvisoRapido('Ya se están generando los mensajes. Espera a que termine.', 'aviso');
    return;
  }

  // Base: lo que se ve cuando estás eligiendo (el filtro de zonas manda
  // ahí), pero la jornada COMPLETA cuando estás mandando — desde ahí el
  // botón dice "Generar los 10 que faltan" contando toda la selección, y
  // generar menos de los que anuncia es mentir.
  const base = _smsEtapaPanel === 'mandando' ? _smsPendientesHoy() : _smsVisibles();
  const seleccionados = base.map(c=>c._k).filter(k=>_smsSeleccion.has(k));
  if(!seleccionados.length){
    window._ajRepintarPanel('Selecciona al menos un cliente.', 'error');
    return;
  }
  const plantilla = (_smsPlantillaNat || '').trim();
  if(_smsFuente === 'plantilla' && !plantilla){
    window._ajRepintarPanel('Escribe una plantilla primero.', 'error');
    return;
  }

  // ═══ REANUDAR EN VEZ DE EMPEZAR DE CERO ═══
  // Si una tanda anterior se cortó a la mitad, volver a tocar Generar
  // rehacía los que ya estaban: otra vez el tiempo y otra vez la cuota.
  // Si faltan algunos, se generan SOLO esos. Si ya están todos, es que
  // el gestor quiere rehacerlos a propósito, y entonces sí van todos.
  const faltan = seleccionados.filter(k=>!_smsMensajes[k]);
  const objetivo = faltan.length ? faltan : seleccionados;

  _smsGenerando = true;
  try{
    await _smsGenerarTanda(objetivo, plantilla);
  } finally {
    _smsGenerando = false;
  }
}

async function _smsGenerarTanda(seleccionados, plantilla){
  const miTanda = _smsTandaId;
  let ok = 0, fallidos = 0, motivo = '', seguidos429 = 0;

  for(const k of seleccionados){
    // ═══ TANDA ZOMBI ═══
    // Reabrir el panel ya no deja corriendo el bucle anterior. Antes
    // seguía vivo escribiendo en _smsMensajes mientras _smsPrepararNativo
    // reiniciaba el estado por debajo: el contador cantaba "Generando 70
    // de 119" sobre un panel que decía "Clientes elegidos 0 de 119".
    if(miTanda !== _smsTandaId) return;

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
      seguidos429 = 0;
    }catch(e){
      console.error('[ConvAU envío] no se pudo generar para', c.nombre, e);
      _smsMensajes[k] = '';
      _smsEstado[k] = 'error';
      fallidos++;
      // Se guarda el PRIMER motivo. "N fallaron" sin decir por qué no
      // sirve: el gestor no sabe si esperar, escribir a mano o avisar.
      if(!motivo) motivo = String((e && (e.message || e.code)) || 'error');

      // Freno cuando la cuota dice que no. Sin esto, 119 clientes son
      // 119 llamadas seguidas contra un límite por minuto: en cuanto
      // aparece el primer 429 fallan todas las demás en cadena.
      if(/429|quota|RESOURCE_EXHAUSTED|exhaust/i.test(motivo)){
        seguidos429++;
        await new Promise(r=>setTimeout(r, Math.min(2000*seguidos429, 10000)));
      }
    }

    // ═══ SE GUARDA CADA MENSAJE, NO AL FINAL ═══
    // Antes el único guardado estaba después del bucle. Una tanda de 119
    // que se detuviera en el 70 perdía los 70: en disco seguía la foto de
    // ANTES de generar. Con esto, lo generado ya está a salvo aunque
    // Android mate la pestaña a media tanda.
    _smsGuardarProgreso();
  }

  // Orden de envío = el del listado de hoy SIN filtro de zona.
  //
  // Antes salía de _smsOrdenListado(), que sí está filtrado: generar
  // estando en una colonia borraba de la cola a los de todas las demás,
  // aunque ya tuvieran su mensaje escrito. Filtrar es una forma de
  // mirar, no de sacar a nadie del día.
  //
  // Se conserva quién ya iba enviado por si se regenera a media jornada.
  _smsOrden = _smsOrdenarCola(
    _smsPendientesHoy().map(c=>c._k).filter(k=>_smsSeleccion.has(k) && _smsMensajes[k])
  );
  _smsAbiertoK = null;
  // Elegir ya se hizo: la lista se pliega y el panel queda en modo
  // mandar. Vuelve a abrirse con "Cambiar la selección".
  if(ok) _smsEtapaPanel = 'mandando';
  _smsGuardarProgreso();

  // El límite diario de la IA es COMPARTIDO entre los gestores: si uno lo
  // agota, a los demás les fallan todas. Es la causa que más desconcierta
  // —"a mí me funciona y a él no"— así que se nombra.
  const pista = /429|quota|RESOURCE_EXHAUSTED|exhaust/i.test(motivo)
    ? ' Se agotó la cuota diaria de la IA, que es compartida entre los gestores. Usa una plantilla, o inténtalo mañana.'
    : (/network|fetch|timeout/i.test(motivo)
        ? ' Parece que no hubo red. Revisa la señal y vuelve a generar.'
        : (motivo ? ' Motivo: ' + motivo : ''));

  window._ajRepintarPanel(
    fallidos
      ? `${ok} mensajes listos. ${fallidos} fallaron.${pista}`
      : `${ok} mensajes listos. Revísalos y toca Enviar.`,
    fallidos ? 'aviso' : 'ok'
  );
}

function _smsEnviarNativo(){
  _smsInvalidar();   // se va a decidir a quién mandar: con la cartera de ahora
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

  // El guardrail marca el texto cuando encuentra una cifra no autorizada
  // o cuando la respuesta se cortó. Esa marca existe para que NO salga
  // así, pero nada impedía mandarla: el cliente recibía un WhatsApp que
  // empezaba con "⛔ [REVISAR — …]". En una cobranza formal eso es peor
  // que no mandar nada.
  if(_smsNecesitaRevision(k)){
    window._ajRepintarPanel(
      `El mensaje de ${c.nombre || 'ese cliente'} está marcado para revisar. ` +
      'Corrígelo en su tarjeta y borra la marca del inicio, o márcalo a mano para saltarlo.', 'error');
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
      // La hora, para el resumen del día. Se toma al ABRIR WhatsApp, que
      // es el único instante que la app conoce de verdad: cuándo se tocó
      // "enviar" allá dentro no lo sabe nadie más que WhatsApp.
      _smsHoras[k] = new Date().toLocaleTimeString('es-MX',
        {hour:'2-digit', minute:'2-digit', hour12:false});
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
