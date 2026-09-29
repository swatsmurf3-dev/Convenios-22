// ═══════════════════════════════════════════════════════════════
// ia-mensajes.js — Generador de mensaje de cobranza (WhatsApp), panel v1 y v2
// window.generarMensajeIA / window.generarMensajeIAv2
// window.enviarMensajeIA / window.guardarMensajeIA
// ES module. DB/_wk/calidadPago/db/ref/push vienen del script principal (inline, no
// importable como módulo) vía puente window.X — ver bloque final de este archivo y los
// puntos de puente en index.html. El resto de dependencias sí son import/export ESM reales.
// ═══════════════════════════════════════════════════════════════

import { renderPanelChips, aplicarPanelUI, _iaPanelV2 , segundaVueltaIA } from './ia-shared.js';
import { resetPanelNegociacionIA } from './ia-negociacion.js';
import { validarSalidaIA, revisarYCorregirIA, cifrasAutorizadasIA } from './ia-guardrail.js';
import { instalarCampos, campoTexto, campoNum, camposRestaurar, camposLimpiar,
         campoEscribir } from './ia-campos.js';
// Nada que lleve imagen sale hacia la red sin pasar por aquí: la
// función de Netlify no admite más de 6 MB y la cámara da 3–8.
// Ver la cabecera de ia-imagen.js.
import { prepararImagen, archivoADataUrl, ESCANEO_NORMAL, ESCANEO_DEGRADADO } from './ia-imagen.js';
instalarCampos();   // un solo escucha para todos los campos, sobrevive a los re-render

// La pantalla nativa vive en index.html, que NO es un módulo y no puede
// importar de aquí. _msgSet() escribía solo en el DOM, así que un campo
// sin input —dir-cuenta— se tragaba lo tecleado sin decir nada. Con
// esto, _msgSet lo usa cuando está y cae al DOM cuando no.
window.campoEscribir = campoEscribir;
// Y el lector, por el mismo motivo, que faltaba. _msgVal() —el que arma
// el `valor` de cada campo de la hoja nativa— leía SOLO el DOM, así que
// para un campo sin input devolvía siempre cadena vacía: `dir-cuenta` y
// `dir-oferta` se repintaban en blanco en cada toque de chip aunque el
// almacén los tuviera. Escribir y leer tienen que pasar por el mismo
// sitio o el campo se vacía solo.
window.campoTexto = campoTexto;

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
// ══════════════════════════════════════════════════════════════════
// EL SITIO DE NETLIFY, EN UN SOLO LUGAR
// ══════════════════════════════════════════════════════════════════
// Esta es LA ÚNICA línea que hay que tocar si algún día el proyecto se
// muda a otra cuenta o a otro sitio de Netlify. Las URLs de las
// funciones se arman a partir de aquí; antes cada una repetía el
// dominio completo, y una mudanza significaba acordarse de todas.
//
// Si cambias esto, recuerda dos cosas que no viven en el código:
//   1. El sitio nuevo necesita GEMINI_API_KEY en sus variables de
//      entorno, o las dos funciones responden error.
//   2. NO borres el sitio viejo. Los gestores que aún no hayan
//      instalado el APK nuevo lo siguen llamando; un sitio pausado por
//      créditos revive el día 1 del mes, uno borrado no vuelve nunca.
// SITIO NUEVO desde el 10-sep-2026 (v383). Es el CUARTO:
//   1. jade-toffee-d2238c   — sin créditos el 12-ago, a media sesión
//   2. magenta-chaja-f4a2b0 — sin créditos el 9-sep, a media sesión
//   3. conveniosuva         — vivo; se cambió de cuenta el 10-sep
//   4. cobros2              — el de ahora
// NINGUNO SE BORRA: un sitio pausado por créditos revive
// el día 1 del mes, uno borrado no vuelve nunca — y los APK que aún no
// se han actualizado siguen apuntando ahí. Cuando todos los gestores
// tengan un APK posterior a esta versión, los viejos se dan de baja.
//
// QUE ESTO YA VAYA POR EL CUARTO ES EL DATO. Cada mudanza cuesta una
// compilación, porque esta cadena viaja DENTRO del APK: mientras no se
// recompile, el teléfono llama al sitio muerto, no obtiene respuesta y
// cae al motor local SIN AVISAR. Todo parece funcionar y los mensajes
// salen de la versión vieja. La línea de diagnóstico bajo el mensaje
// —«servidor» o «teléfono»— es lo único que lo delata.
//
// Se exporta para que compromisos.js dispare el aviso inmediato sin
// repetir el dominio: dos copias del sitio en dos archivos es una que
// se queda vieja el día que cambie.
export const SITIO_FUNCIONES = 'https://cobros2.netlify.app/.netlify/functions';

// Se expone en window en vez de que compromisos.js lo importe.
//
// Importarlo ataría ese módulo a TODA la cadena de este archivo, que en
// su nivel superior ya exige window.ref y window.db. Hoy funciona por el
// orden de las etiquetas <script>, pero un import lo convertiría en una
// dependencia dura: reordenar los scripts reventaría la carga. Por una
// sola cadena de texto no vale la pena.
//
// Sigue habiendo UNA definición, que era lo que se buscaba.
window.SITIO_FUNCIONES = SITIO_FUNCIONES;

// Reenvía a Gemini con la key puesta del lado del servidor. Lo usan
// todos los generadores, y es el camino de respaldo del de cobranza.
const GEMINI_PROXY_URL = `${SITIO_FUNCIONES}/gemini-proxy`;

// Arma el prompt Y llama a Gemini en el mismo viaje. Ver
// netlify/functions/armar-prompt.mjs. Si no responde, el teléfono arma
// el prompt él mismo y usa GEMINI_PROXY_URL.
export const ARMAR_PROMPT_URL = `${SITIO_FUNCIONES}/armar-prompt`;

// ── LA RED SIN TOPE ES UNA PANTALLA CONGELADA ──────────────────────
// La pantalla nativa se quedaba en "Generando…" para siempre. El
// bloque finally de _msgGenerar SÍ apaga la bandera, pero solo corre si
// la promesa resuelve — y un fetch sin tope no resuelve nunca cuando la
// red se queda a medias, que en la calle pasa todo el rato: se pierde
// la señal en un zaguán y la conexión ni falla ni contesta.
//
// El envoltorio de armar-prompt ya tenía sus 12 segundos. Las llamadas
// directas al proxy no tenían ninguno.
export async function fetchConTope(url, opciones, ms){
  const ctrl = new AbortController();
  const reloj = setTimeout(()=>ctrl.abort(), ms || 30000);
  // ── EL TOPE DEL LLAMADOR NO EXISTIA ──────────────────────────────
  // Object.assign pone {signal: ctrl.signal} AL FINAL, o sea que pisaba
  // el signal que trajera `opciones`. Cinco pantallas creaban su propio
  // AbortController a 12 s para armar el prompt —ficha libre, escaneo,
  // negociacion directa, negociacion, legal— y las cinco veian su tope
  // descartado: el techo real era siempre el de aqui, 30 s. En la calle
  // son 18 segundos de mas mirando "Generando..." antes de que entre el
  // respaldo del telefono.
  //
  // No se usa AbortSignal.any: no esta en todos los WebView de Android.
  // Se enlazan a mano, que funciona en cualquiera.
  const ajeno = opciones && opciones.signal;
  const puente = ajeno ? function(){ ctrl.abort(); } : null;
  if(ajeno){
    if(ajeno.aborted) ctrl.abort();
    else ajeno.addEventListener('abort', puente);
  }
  try {
    return await fetch(url, Object.assign({}, opciones, {signal: ctrl.signal}));
  } finally {
    clearTimeout(reloj);
    if(ajeno && puente) ajeno.removeEventListener('abort', puente);
  }
}

// ══════════════════════════════════════════════════════════════════
// EL TEXTO FINAL LO REVISA EL SERVIDOR (v417 · MIGRACION.md, paso 5)
// ══════════════════════════════════════════════════════════════════
//
// armar-prompt ya sabe devolver el mensaje revisado (`final: true`):
// corre ahí el MISMO ia-guardrail.js con las mismas opciones que cada
// pantalla de aquí, y pide la segunda vuelta si hace falta. Así una
// corrección del guardrail llega con un despliegue de Netlify, no con un
// APK para seis gestores — y es el paso que deja listo el camino de
// Kotlin, que va a pedir el texto final y nada más.
//
// Lo que NO cambia: qué pantallas pasan por el servidor. Solo los
// caminos que ya llamaban a armar-prompt piden `final`.
//
// EL RESPALDO ES EL CAMINO DE SIEMPRE, entero. Si el servidor no
// contesta, si contesta sin `final` (un despliegue viejo de Netlify), si
// `final.ok` no es true o si la corrección aparte no llega, cada
// generador sigue exactamente como antes: revisa aquí, con
// revisarYCorregirIA y segundaVueltaIA. Nunca se queda sin mensaje.
//
// INTERRUPTOR: en false, lo que se manda y lo que se hace vuelve a ser
// byte por byte lo de antes (herramientas/final-en-el-telefono.mjs lo
// comprueba corriendo los generadores de verdad).
export const MENSAJE_FINAL_SERVIDOR = true;

/**
 * Lo que se agrega al cuerpo de la petición a armar-prompt. Apagado no
 * agrega nada, así que el JSON sale idéntico al de antes.
 * `revision` lleva lo que la revisión del servidor necesita y no viajaba
 * (hoy solo negociación: el monto manual de la ficha).
 */
export function pedirFinalIA(revision){
  if(!MENSAJE_FINAL_SERVIDOR) return {};
  return revision ? {final:true, revision} : {final:true};
}

// Un bloque `final` se usa solo si trae todo lo que el generador va a
// leer. Uno a medias no se completa con lo de aquí: se descarta entero y
// se revisa en el teléfono.
function _finalUsableIA(f){
  return !!(f && f.ok === true
    && typeof f.texto === 'string' && f.texto.trim()
    && typeof f.textoPrimero === 'string' && f.textoPrimero.trim()
    && f.revision && typeof f.revision === 'object'
    && typeof f.revision.resumen === 'string' && Array.isArray(f.revision.criticos));
}

/**
 * El bloque `final` de la respuesta de armar-prompt, listo para usar, o
 * null — y con null el generador revisa aquí como siempre.
 *
 * Si la segunda vuelta no cupo en los 10 s del servidor, la respuesta
 * trae `pendiente:'correccion'` y un paquete: se pide en OTRA petición,
 * corta, en vez de una larga que Netlify cortaría. Si esa segunda
 * petición falla, también null: revisar aquí vuelve a pedir la segunda
 * vuelta por gemini-proxy, que es lo que se hacía antes.
 */
export async function finalDelServidorIA(js){
  if(!MENSAJE_FINAL_SERVIDOR) return null;
  const f = js && js.final;
  if(!_finalUsableIA(f)) return null;
  if(f.pendiente !== 'correccion') return f;
  if(!f.correccion) return null;
  try{
    const res = await fetchConTope(ARMAR_PROMPT_URL, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({final:true, correccion:f.correccion})
    }, 12000);
    if(!res.ok){
      window._traza && window._traza('ia-mensajes/correccion', 'el servidor contestó '+res.status+': se revisa en el teléfono');
      return null;
    }
    const js2 = await res.json();
    const g = js2 && js2.final;
    if(_finalUsableIA(g) && g.pendiente !== 'correccion') return g;
    window._traza && window._traza('ia-mensajes/correccion', 'la corrección llegó sin texto final: se revisa en el teléfono');
  }catch(e){
    window._traza && window._traza('ia-mensajes/correccion', e);
  }
  return null;
}

/** Lo mismo que devuelve revisarYCorregirIA, sacado del bloque `final`. */
export function revisionDelServidorIA(f){
  return { texto: f.texto, gr: f.revision, seRepitio: !!f.seRepitio, mejoro: !!f.mejoro };
}

/**
 * Para la línea de diagnóstico: quién revisó el texto. «servidor» en esa
 * línea siempre quiso decir "el prompt lo armó Netlify"; desde que la
 * revisión también puede ser de allá, hay que decir cuál fue. Con el
 * interruptor apagado no dice nada, igual que antes.
 */
export function etiquetaRevisionIA(delServidor){
  return MENSAJE_FINAL_SERVIDOR ? (' · revisión en ' + (delServidor ? 'servidor' : 'teléfono')) : '';
}

// Etapa de seguimiento: define cuánta certeza tiene el cobrador sobre si el cliente ya pagó,
// lo cual determina si el mensaje puede afirmar el impago o debe sonar a pregunta/recordatorio.
// ── NÚCLEO PURO ──────────────────────────────────────────────────
// Las tablas de contenido y los constructores puros se movieron a
// ia-nucleo.js para poder compartirlos con la función de Netlify que
// armará los prompts del lado del servidor. Aquí se importan y se
// vuelven a exportar sin cambios, así que los cuatro módulos que ya
// los tomaban de este archivo (ia-directos, ia-negociacion,
// centro-envio, ia-legal) siguen funcionando exactamente igual, sin
// tocar una línea suya.
import {
  MODELOS_REDACCION, MODELOS_EXTRACCION,
  ETAPAS_IA, ETAPAS_IA_LABEL, TONOS_IA, TONOS_IA_LABEL, TONOS_IA_LABEL_LEGACY,
  EXTENSIONES_IA, SOLUCIONES_IA, ANGULOS_IA, EJEMPLOS_FEWSHOT_IA, PERFILES_PAGO_IA,
  APERTURAS_ESTILO_IA, CIERRES_ESTILO_IA, APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG,
  obtenerSemillaVariabilidadIA, obtenerEjemploFewShotIA, obtenerConsecuenciasIA,
  estiloAleatorioIA,
  obtenerArgumentosIA, obtenerBloquePerfilIA, obtenerBloqueAvanceIA, bloqueHoyIA,
  calcularSaldoConvenioIA, construirBloqueDatosIA, construirBloqueDatosRecadoIA,
  revisarNombreRefIA,
  SITUACIONES_V2, OBJETIVOS_V2, PRESIONES_V2, EXTENSIONES_V2,
  RELACIONES_V2, SITUACIONES_UNIFICADAS_V2,
  construirSystemPromptV2IA, construirBloqueAcuerdoIA,
  _sitInstr, ESQUELETOS_V2_IA, PERFILES_V2_IA,
  resolverSituacionV2, extensionDeV2, SIN_CONSECUENCIAS_V2, dentroDeHorarioIA,
  construirBloqueContextoIA, configGeneracionIA, leerNotaRecadoIA,
  leerRespuestaIA, pedirConEsperaIA,
  construirSystemPromptSmsIA,
  cifraPermitidaIA,
  propuestaPermitidaIA
} from './ia-nucleo.js';

let _iaEtapa = 'visita';
let _iaIncluirMonto = true;
// ── CUÁL DE LAS DOS CIFRAS ENTRA AL MENSAJE (v359) ──────────────────
// 'requerido' es el camino de siempre: el atraso, como información.
// 'sugerido' cambia el oficio de la cifra — pasa a ser la cantidad que
// se le pide. Nunca las dos: ver construirBloqueDatosIA.
//
// Arranca en 'requerido' y se repone al abrir cada cliente. Si se
// quedara pegado, el siguiente mensaje pediría una cantidad concreta a
// alguien con quien no se acordó ninguna, y eso no se ve: el mensaje
// sale completo y correcto.
let _iaCifra = 'requerido';
ETAPAS_IA_LABEL.dialogo = '🗣️ Saber qué pasó'; // v406: etiqueta de plantillas guardadas con esta situación (no está en ETAPAS_IA a propósito: el SMS de la tanda no la ofrece)
ETAPAS_IA_LABEL.negociacion = '🤝 Negociación'; // etiqueta para plantillas guardadas del modo negociación (no agrega chip al selector de ETAPAS_IA)
// Compatibilidad con plantillas guardadas antes de este cambio, que usaban "tono" en vez de "etapa"
let _iaExtension = 'normal';
// Deudor por omisión: es casi toda la cartera, y equivocarse hacia el
// referencia metería el recado en un mensaje al titular.
let _iaRelacion = 'deudor';

// ══════════════════════════════════════════════════════════════════
// LA REFERENCIA — un solo sitio que dice a quién le llega el recado
// ══════════════════════════════════════════════════════════════════
//
// Hasta v324 el chip de Referencia cambiaba el TEXTO y no el DESTINO:
// se generaba un recado impecable —"su número me aparece como
// referencia de la señora Fulana"— y enviarMensajeIA lo mandaba al
// teléfono del propio deudor, que es la única persona del mundo a la
// que ese mensaje no tiene sentido mandarle.
//
// Estas dos funciones son la única puerta por la que se lee el dato.
// Están aquí y no en cada llamador porque son tres —el prompt del
// teléfono, el cuerpo que va al servidor y el envío— y basta con que
// uno lea de otro sitio para que el mensaje se arme para una persona y
// salga hacia otra.
function _iaRefTel(){
  return campoTexto('ia-ref-tel').replace(/\D/g,'').slice(-10);
}
function _iaRefNombre(){
  return campoTexto('ia-ref-nombre').trim();
}
/**
 * Los detalles del recado (v327). Tercer campo de la referencia y misma
 * puerta única que los otros dos: lo leen el prompt del teléfono, el
 * cuerpo que va al servidor y la validación de la pantalla.
 *
 * OJO: NO es `_iaContexto`. Aquél está escrito para el deudor y en un
 * recado entra mudo a propósito (ver construirPromptRecadoRefIA). Éste
 * habla de la referencia y sí cambia el mensaje — por eso son dos
 * campos y no uno con dos usos.
 */
function _iaRefContexto(){
  return campoTexto('ia-ref-contexto').trim();
}

/**
 * Por qué el saludo no va a llevar el nombre que se tecleó, si es el
 * caso. Lo pregunta _msgValidar() antes de generar: rechazar el nombre
 * y no decirlo sería un silencio, y el gestor vería salir el recado sin
 * saludo sin nada que mirar.
 */
window._iaMotivoNombreRef = function(txt){
  const r = revisarNombreRefIA(txt == null ? _iaRefNombre() : txt);
  return r.motivo;
};
/** ¿Este mensaje es un recado a un tercero? Una sola pregunta, un solo lugar. */
function _iaEsRecado(){ return _iaRelacion === 'referencia'; }

/**
 * A QUIÉN LE LLEGA EL MENSAJE DE LA FICHA, en un solo objeto.
 *
 * Lo consumen tres sitios: el envío de aquí abajo, la cabecera de la
 * pantalla nativa (_msgContexto en index.html) y su validación antes de
 * generar. Que la pantalla diga una cosa y el envío haga otra es
 * exactamente el fallo que esta versión viene a cerrar, así que los
 * tres preguntan aquí en vez de rearmar la regla cada uno.
 */
window._iaDestinoMensaje = function(){
  const c = (window.DB||{})[window._wk];
  const esRecado = _iaEsRecado();
  const tel = esRecado ? _iaRefTel() : String((c && c.telefono) || '').replace(/\D/g,'').slice(-10);
  return {
    esRecado,
    tel,
    listo: tel.length === 10,
    nombre: esRecado ? _iaRefNombre() : String((c && c.nombre) || ''),
    // A quién se BUSCA. En un recado es el titular, y es el dato que
    // hace entendible la cabecera: "recado para localizar a Fulana".
    buscado: String((c && c.nombre) || '')
  };
};
// MIGRACIÓN DE TONO A PRESIÓN. Los cuatro tonos viejos siguen guardados
// en el teléfono de cada gestor; se traducen una sola vez al nivel de
// presión equivalente para que nadie pierda su preferencia:
//   formal → media · cercano → suave · firme → alta · empático → suave
const _TONO_A_PRESION = {formal:'media', cercano:'suave', firme:'alta', empatico:'suave'};
let _iaTono = (function(){
  try{
    const g = localStorage.getItem('iaTono') || '';
    if(_TONO_A_PRESION[g]) return _TONO_A_PRESION[g];
    if(['suave','media','alta'].includes(g)) return g;
  }catch(err){ window._traza && window._traza("ia-mensajes/_iaTono", err); }
  return 'media';
})();
let _iaObjetivo = 'hoy';
let _iaContexto = '';

// Lo que el gestor anotó de lo que dijo el cliente. Viene del panel v2 y
// es de lo que más personaliza el mensaje: el motor lo parafrasea, nunca
// lo cita textual.
// El texto vive en ia-nucleo.js y lo comparten las tres pantallas con el
// servidor. Tenerlo escrito aquí era la tercera copia de la misma frase.
function _iaContextoBloque(){ return construirBloqueContextoIA(_iaContexto); }
window.setObjetivoIA = function(v){ _iaObjetivo = v; renderObjetivoChips(); };
// Encajador público: la pantalla de número libre lleva su propio estado
// (_msgLibre) y necesita el mismo árbitro sin tocar el de la ficha.
window.iaObjetivoEncajado = function(etapa, objetivo){
  return resolverSituacionV2({etapa, objetivo}).objetivoEf;
};
window.setContextoIA = function(v){ _iaContexto = String(v || ''); };
// ── LA OFERTA DEL PAX ────────────────────────────────────────────────
// Texto libre a propósito: no hay catálogo de tipos de oferta ni lo va a
// haber. Lo que el PAX autoriza cambia por campaña y por cliente, y un
// menú de opciones obliga a mantener una tabla que siempre va a ir por
// detrás del dispositivo. El gestor copia lo que ve; la app no interpreta.
let _iaOferta = '';
window.setOfertaIA = function(v){ _iaOferta = String(v || ''); };
window.getOfertaIA = function(){ return _iaOferta; };

let _iaSolucion = 'auto';
const PERSREF = window.ref(window.db,'plantillasMensajes/personalizadas');

function renderEtapaChips(){
  const cont = document.getElementById('ia-tono-chips');
  if(!cont) return;
  // Las 5 SITUACIONES, no las 3 etapas viejas: se ganan "pasé y no
  // estaba" y "promesa incumplida". El generador busca en esta misma
  // tabla (SITUACIONES_V2.find), así que ofrecer otra aquí dejaría
  // opciones que el motor no reconoce.
  cont.innerHTML = SITUACIONES_V2.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_iaEtapa?' active':''}" onclick="window.setEtapaIA('${t.v}')">${t.l}</button>`
  ).join('');
  renderMontoCheck();
}
window.setEtapaIA = function(v){
  if(v===_iaEtapa) return; // tap en el chip ya activo NO debe resetear el checkbox de monto en silencio
  _iaEtapa = v;
  const et = ETAPAS_IA.find(e=>e.v===v);
  _iaIncluirMonto = et ? et.montoDefault : true;
  // El objetivo se reencaja aquí y no al generar: la pantalla se repinta
  // justo después, y así el chip que queda marcado es el que se va a usar.
  _iaObjetivo = resolverSituacionV2({etapa:v, objetivo:_iaObjetivo}).objetivoEf;
  renderEtapaChips();
  renderObjetivoChips();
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
// Solo dos valores. Cualquier otra cosa cae a 'requerido', que es el
// camino que no cambia el oficio de la cifra: ante la duda, informar el
// atraso es lo que la app lleva haciendo desde siempre.
window.setCifraIA = function(v){ _iaCifra = (v === 'sugerido') ? 'sugerido' : 'requerido'; };
renderEtapaChips();

// Chips del OBJETIVO: qué quieres que pase con este mensaje. Define el
// cierre que pide el prompt (pagar hoy / responder / aceptar una salida).
function renderObjetivoChips(){
  const cont = document.getElementById('ia-objetivo-chips');
  if(!cont) return;
  cont.innerHTML = _iaObjetivosDe(_iaEtapa).map(o=>
    `<button type="button" class="ia-tono-chip${o.v===_iaObjetivo?' active':''}" onclick="window.setObjetivoIA('${o.v}')">${o.l}</button>`
  ).join('');
}

function renderTonoChips(){
  const cont = document.getElementById('ia-estilo-chips');
  if(!cont) return;
  // PRESIÓN, no tono: además de la voz decide si el mensaje puede
  // mencionar consecuencias, que es la parte con peso legal. El
  // generador busca en PRESIONES_V2; ofrecer los tonos viejos aquí
  // hacía que los cuatro cayeran al mismo respaldo ('media').
  cont.innerHTML = PRESIONES_V2.map(t=>
    `<button type="button" class="ia-tono-chip${t.v===_iaTono?' active':''}" onclick="window.setTonoIA('${t.v}')">${t.l}</button>`
  ).join('');
}
window.setTonoIA = function(v){
  _iaTono = v; renderTonoChips();
  try{ localStorage.setItem('iaTono', v); }catch(err){ window._traza && window._traza("ia-mensajes/setTonoIA", err); }
};
renderTonoChips();
renderObjetivoChips();

function renderExtensionChips(){
  const cont = document.getElementById('ia-extension-chips');
  if(!cont) return;
  cont.innerHTML = EXTENSIONES_IA.map(e=>
    `<button type="button" class="ia-tono-chip${e.v===_iaExtension?' active':''}" onclick="window.setExtensionIA('${e.v}')">${e.l}</button>`
  ).join('');
}
window.setRelacionIA = function(v){ _iaRelacion = v; };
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
  const ps=document.getElementById('ia-pago-sugerido'); if(ps) ps.value='';
  _iaCifra='requerido';
  const res=document.getElementById('ia-resultado'); if(res) res.style.display='none';
  const prev=document.getElementById('ia-preview'); if(prev) prev.value='';
  const msg=document.getElementById('ia-guardar-msg'); if(msg) msg.textContent='';
  _iaEtapa='visita'; _iaIncluirMonto=true; renderEtapaChips();
  _iaTono='media'; renderTonoChips();
  _iaObjetivo='hoy'; renderObjetivoChips();
  _iaContexto=''; const ctx=document.getElementById('ia-contexto'); if(ctx) ctx.value='';
  // ── LA OFERTA ES POR CLIENTE, COMO EL CONTEXTO ────────────────────
  // Se limpiaba el contexto y NO la oferta, siendo la oferta la de las
  // dos que trae cifras. resetPanelIA corre al abrir el panel de CADA
  // cliente: sin esta línea, la liquidación que capturaste para Rafael
  // seguía viva al abrir al siguiente y entraba a su mensaje dentro de
  // "el banco autorizó exactamente esto" — con las cifras de otra
  // persona, firmado como Banco Azteca y por escrito.
  //
  // Se limpian LOS DOS: la variable del módulo y el textarea, porque la
  // hoja nativa arma el campo leyendo el DOM (_msgVal('ia-oferta')) y
  // dejar uno de los dos puesto reintroduce el arrastre por el otro lado.
  _iaOferta=''; const ofr=document.getElementById('ia-oferta'); if(ofr) ofr.value='';
  // v327: los detalles del recado son de ESTA referencia y de este
  // cliente. Sin limpiarlos, el siguiente recado sale escrito como si
  // aquella persona ya te hubiera contestado — o peor, se frena por un
  // «pidió que no le escriba» que era de otra.
  campoEscribir('ia-ref-contexto','');
  _iaExtension='normal'; renderExtensionChips();
  _iaSolucion='auto'; renderSolucionChips();
  // ── LA RELACIÓN TAMBIÉN ES POR CLIENTE (v325) ─────────────────────
  // Faltaba en esta lista, y desde que el chip cambia el DESTINO del
  // mensaje deja de ser un descuido cosmético: dejarlo pegado en
  // 'referencia' significa abrir al siguiente cliente con la pantalla
  // preparada para escribirle a un tercero. El teléfono de la
  // referencia sí está por cliente —ámbito `ia-` en ia-campos.js— así
  // que lo peor que pasaba era quedarse sin poder enviar, pero el
  // gestor no tenía cómo saber por qué.
  //
  // Es el mismo caso que la oferta de aquí arriba: lo que apunta a UNA
  // persona no puede sobrevivir al cambio de persona.
  _iaRelacion='deudor';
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

// ── Few-shot: patrones de referencia por etapa, calcados de las reglas reales de ETAPAS_IA ──
// (nunca copiar/pegar ejemplos genéricos aquí — deben respetar las mismas restricciones legales
// que etapaObj.instr, o el modelo puede clonar un patrón que viole esas reglas)
//
// Se rotan 3 variantes por etapa porque el few-shot funciona clonando el patrón: con un solo
// ejemplo, el modelo copia su fórmula de saludo y anula la instrucción de [VARIACIÓN]. Las
// variantes deben diferir en apertura y orden de ideas, no solo en sinónimos.
// Ninguna variante cita un monto: el monto es opcional (_iaIncluirMonto) y un ejemplo que lo
// muestre empujaría al modelo a inventar uno en las etapas que no lo reciben.






// Versión negociación: sin presentación ni saludo protocolar (ese modo continúa una conversación).
function variedadLeerIA(tool){
  try{ return JSON.parse(localStorage.getItem('iaVar:'+tool))||{a:[],c:[]}; }catch(e){ return {a:[],c:[]}; }
}
// ── LA MEMORIA ENTRE CLIENTES ESTABA ROTA POR DOS SITIOS (v358) ──────
// Esta es la única memoria que importa cuando se mandan cientos de
// mensajes al día: guarda cómo abrieron y cerraron los últimos mensajes
// a OTROS clientes para que el siguiente no salga calcado.
//
// FALLO 1 · EL CIERRE NO SE GUARDABA NUNCA. Partía por SALTOS DE LÍNEA,
// y desde que la cadencia es «UN SOLO PÁRRAFO, sin líneas en blanco» el
// mensaje entero es UNA línea. El bucle que busca la última se saltaba
// toda línea con «Controla Mx» —puesto para ignorar la firma— y eso es
// ahora el mensaje completo: `ultima` salía vacía y `v.c` se quedaba
// permanentemente en cero. Comprobado sobre los seis mensajes reales del
// 8-sep: 3 aperturas guardadas, 0 cierres. O sea que la petición final
// —lo más repetitivo del mensaje— nunca ha estado en la lista de
// prohibidas.
//
// FALLO 2 · GUARDABA LA INSTANCIA, NO LA FÓRMULA. Los 90 primeros
// caracteres incluyen el trato, el nombre y el número de cuenta, así que
// tres mensajes con el MISMO molde se le enseñan al modelo como tres
// textos distintos y no puede ver qué tiene que evitar. Además metía
// nombres y cuentas de otros clientes dentro del prompt sin necesidad.
//
// Ahora se parte por FRASES, se normaliza lo que cambia de cliente a
// cliente, y la ventana sube de 6 a 10: con cuarenta mensajes por
// jornada, seis es media hora de memoria.
// v381 · DE 10 A 3. Medido sobre un prompt real: [FÓRMULAS QUEMADAS] con
// la ventana llena pesaba ~6,500 caracteres, el 27% del prompt, y no se
// vacía nunca (vive en localStorage). Del décimo mensaje en adelante
// estaban quemadas las veinte formas naturales de abrir y cerrar un
// cobro, y el modelo tenía que retorcerse: ahí nacía el "poco a poco van
// perdiendo naturalidad". Su motivo real es que dos mensajes SEGUIDOS no
// salgan calcados, y para eso 3 sirve igual que 10.
const VAR_VENTANA_IA = 3;
function variedadNormalizarIA(t){
  return String(t)
    .replace(/\([^)]*\d[^)]*\)/g, '(cuenta)')             // (01-01-07604-44859523)
    .replace(/\$\s?[\d.,]+/g, '$monto')                    // $456 · $1,250
    .replace(/\b(señor|señorita)\s+[^\s,.;:]+(\s+[^\s,.;:]+)?/gi, '$1 NOMBRE')
    .replace(/\s+/g, ' ').trim();
}
function variedadRegistrarIA(tool, texto){
  try{
    // Frases, no líneas: el mensaje es un párrafo corrido.
    const frases=String(texto)
      .replace(/\n+/g,' ')
      .split(/(?<=[.!?¿?])\s+/)
      .map(x=>x.trim())
      .filter(x=>x.length>12);
    if(!frases.length) return;
    const esFirma = L => /^[\d\s\-+()·|]+$/.test(L)
                      || /^(Controla Mx|Gestor asignado)/i.test(L);
    // La CORTESÍA DE CIERRE no entra en la lista de quemadas: desde la
    // v357 va en el 100% de los mensajes por instrucción, y meterla aquí
    // sería prohibir lo que otra regla manda — la contradicción que este
    // motor viene arrastrando. Lo que interesa es la PETICIÓN, que es la
    // frase anterior.
    const esCortesia = L => /^(quedo|estoy|me pongo|quedamos)\s+(a sus [oó]rdenes|atento|pendiente)/i.test(L)
                         || /^(gracias|muchas gracias)\b/i.test(L);
    const utiles = frases.filter(x=>!esFirma(x) && !esCortesia(x));
    if(!utiles.length) return;
    // LA APERTURA NO ES LA PRIMERA FRASE, SON LOS PRIMEROS CARACTERES.
    // Unos mensajes ponen punto tras el saludo y otros coma, así que por
    // frases se guardaba a veces «Buenas noches señorita NOMBRE.» a
    // secas — y prohibir eso es prohibir el saludo, que es obligatorio.
    // Por caracteres, lo que queda guardado es siempre el MOLDE.
    const primera=variedadNormalizarIA(utiles.join(' ')).slice(0,110);
    const ultima =variedadNormalizarIA(utiles[utiles.length-1]).slice(0,110);
    const v=variedadLeerIA(tool);
    v.a=[primera, ...v.a.filter(x=>x!==primera)].slice(0,VAR_VENTANA_IA);
    if(ultima && ultima!==primera) v.c=[ultima, ...v.c.filter(x=>x!==ultima)].slice(0,VAR_VENTANA_IA);
    localStorage.setItem('iaVar:'+tool, JSON.stringify(v));
  }catch(err){ window._traza && window._traza("ia-mensajes/variedadRegistrarIA", err); }
}
function bloqueVariedadIA(tool){
  const v=variedadLeerIA(tool);
  if(!v.a.length && !v.c.length) return '';
  const A=v.a.length?('Aperturas recientes — tu PRIMERA línea debe sonar distinta a TODAS estas:\n'+v.a.map(x=>'· "'+x+'"').join('\n')):'';
  const C=v.c.length?('Cierres recientes — tu petición final debe formularse distinto a TODOS estos:\n'+v.c.map(x=>'· "'+x+'"').join('\n')):'';
  return '[FÓRMULAS QUEMADAS] Así abrieron y cerraron los últimos mensajes a OTROS clientes. Lo que está prohibido es repetir la FÓRMULA — el giro, el orden de las palabras, la manera de pedir —, no las partes obligatorias: el saludo, la identificación y la cortesía van igual siempre y no cuentan como repetición. NOMBRE, (cuenta) y $monto son huecos, no texto.\n'+[A,C].filter(Boolean).join('\n');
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
    return `[NO REPETIR] Este cliente ya recibió antes el siguiente mensaje en esta misma situación. Tu nuevo mensaje tiene que apoyarse en otro argumento y no reciclar sus frases. Cambia también por dónde empiezas, salvo que el formato del mensaje te obligue a un arranque fijo:\n"${prev}"`;
  }catch(e){ return ''; }
}
function guardarPrevMsgIA(clave, etapa, texto){
  try{ localStorage.setItem(`iaPrevMsg:${clave}:${etapa}`, String(texto).slice(0,500)); }catch(err){ window._traza && window._traza("ia-mensajes/guardarPrevMsgIA", err); }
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
  }catch(err){ window._traza && window._traza("ia-mensajes/tel", err); }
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
  }catch(err){ window._traza && window._traza("ia-mensajes/_historialIAEscribir", err); }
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
function borrarHistorialIA(clave){ try{ localStorage.removeItem(`iaHistorial:${clave}`); }catch(err){ window._traza && window._traza("ia-mensajes/borrarHistorialIA", err); } }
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
  }catch(err){ window._traza && window._traza("ia-mensajes/guardarContactoIA", err); }
}
function borrarContactoIA(clave){ try{ localStorage.removeItem(CONTACTO_IA_PREFIJO+clave); }catch(err){ window._traza && window._traza("ia-mensajes/borrarContactoIA", err); } }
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
        }catch(err){ window._traza && window._traza("ia-mensajes/limpiarHistorialesViejosIA", err); }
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
  }catch(err){ window._traza && window._traza("ia-mensajes/limpiarHistorialesViejosIA", err); }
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
// ── LAS PALANCAS GASTADAS, POR CLIENTE ─────────────────────────────
// Se guardan las de los DOS últimos mensajes, no las de todos: con siete
// palancas en el catálogo, recordarlas todas dejaría la bolsa plana y la
// rotación volvería a ser azar puro. Dos vueltas bastan para que no se
// repita la misma dos veces seguidas, que es lo que se nota.
//
// Y no son una exclusión: obtenerPersuasionIA las manda al fondo de la
// bolsa (peso 1), nunca fuera. Una palanca que de verdad le funciona a
// este cliente puede volver a salir.
const _PAL_MAX = 2;

function leerPalancasGastadasIA(clave){
  try{
    const j = localStorage.getItem('iaPalancas:'+clave);
    const a = j ? JSON.parse(j) : [];
    return Array.isArray(a) ? a.flat().filter(x=>typeof x==='string') : [];
  }catch(err){ window._traza && window._traza('ia-mensajes/leerPalancas', err); return []; }
}

function guardarPalancasGastadasIA(clave, usadas){
  if(!clave || !Array.isArray(usadas) || !usadas.length) return;
  try{
    const j = localStorage.getItem('iaPalancas:'+clave);
    const prev = j ? JSON.parse(j) : [];
    const vueltas = (Array.isArray(prev) ? prev : []).concat([usadas]).slice(-_PAL_MAX);
    localStorage.setItem('iaPalancas:'+clave, JSON.stringify(vueltas));
  }catch(err){ window._traza && window._traza('ia-mensajes/guardarPalancas', err); }
}

function obtenerBloqueMisMensajesIA(clave){
  const mios=leerHistorialIA(clave).filter(t=>t && t.quien==='gestor');
  if(!mios.length) return '';
  const lista=mios.slice(-4).map(t=>'· "'+String(t.texto).slice(0,220)+'"').join('\n');
  // "ni su estructura" se retiró: valía para un chat, pero este mismo
  // bloque lo recibe también la NOTIFICACIÓN FORMAL, cuya estructura es
  // obligatoria. Pedirle que no la recicle lo ponía a pelear contra su
  // propio formato y degradaba el documento del segundo mensaje en
  // adelante. Lo que no debe repetirse son las FRASES y el ARGUMENTO;
  // qué cuenta como repetirse en un documento se aclara en el núcleo.
  return `[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — NO SUENES IGUAL] Tu mensaje nuevo tiene que apoyarse en otro argumento y no reciclar sus frases. Cambia también por dónde empiezas, salvo que el formato del mensaje te obligue a un arranque fijo:\n${lista}`;
}

// ── Diagnóstico de ocupación en el dispositivo (fila informativa en Ajustes) ──
// Chrome/Android contabilizan localStorage en UTF-16: 2 bytes por carácter, clave incluida.
// ── DIAGNÓSTICO COPIABLE (v379) ─────────────────────────────────────
// POR QUÉ. La línea de una fila ya decía los chips, el monto y el
// guardrail. Lo que NO decía es qué sacó el SORTEO ni si el prompt
// cambió de verdad. Dos generaciones con chips distintos pueden producir
// el mismo prompt y desde fuera se ven iguales: se cambia el chip, sale
// otro mensaje por puro azar del pool, y parece que el chip funcionó.
//
// La HUELLA lo zanja. Es un hash del prompt que de verdad se mandó. Dos
// generaciones con la misma huella recibieron instrucciones idénticas:
// si moviste un chip entre las dos, ese chip no movió nada. Es la única
// forma de distinguir "la opción no sirve" de "la opción no llega".
function _huellaIA(t){
  let h = 5381; const x = String(t || '');
  for (let i = 0; i < x.length; i++) h = ((h * 33) ^ x.charCodeAt(i)) >>> 0;
  return h.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

// Marca el chip cuyo valor efectivo NO es el que se eligió. El árbitro
// aplica topes por situación y eso era invisible: elegías 'corto' en
// notificación y salía 'detallado' sin que nada lo dijera.
function _chipIA(etiqueta, pedido, efectivo){
  const p = String(pedido == null ? '—' : pedido), e = String(efectivo == null ? '—' : efectivo);
  return '  ' + etiqueta.padEnd(11) + (p === e ? p : p + ' → ' + e + '   <-- SOBRESCRITO');
}

export function armarDiagnosticoIA(d){
  const prompt = String(d.prompt || '');
  // {2,} y no {3,}: con {3,} se perdían [ROL] y [LEY], que son
  // justamente los dos que hay que ver de un vistazo.
  const bloques = prompt.match(/\[[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ,ÍÓ\/·-]{2,}\]/g) || [];
  // El ángulo va en prosa dentro del encargo; se recorta para verlo sin
  // pegar el prompt entero.
  // El ángulo se escribe de dos formas según el camino, y en extensión
  // corta el motor lo OMITE a propósito. Se distingue "no lo hay" de "no
  // lo encontré": si no casa ninguna forma pero el prompt es corto, es lo
  // primero, y decirlo mal manda a buscar un fallo que no existe.
  const mAng = prompt.match(/te apoyas sobre todo en ([^\n.]{10,150})/i)
            || prompt.match(/Apóyate sobre todo en ([^\n.]{10,150})/i)
            || prompt.match(/\[POR DÓNDE ENTRAS ESTA VEZ\]\s*([^\n]{10,150})/);
  const mEj  = prompt.match(/\[ASÍ SUENA\][^\n]*\n(.{0,90})/);
  return [
    'CONV·AU · DIAGNÓSTICO DEL MENSAJE',
    String(d.build || '?'),
    'pantalla: ' + (d.pantalla || 'ficha') + '  ·  vía: ' + (d.via || '?') +
      // Quién revisó el texto (v417). Sin el dato —interruptor apagado—
      // la línea queda como antes.
      (d.revision ? '  ·  revisión: ' + d.revision : '') +
      '  ·  modelo: ' + String(d.modelo || '?').replace('gemini-', '').replace('-preview', ''),
    '2ª vuelta: ' + (d.seRepitio ? (d.mejoro ? 'sí, corrigió' : 'sí, SIN éxito') : 'no'),
    '',
    'CHIPS  (elegido → efectivo)',
    _chipIA('situación', d.etapa, d.etapaEf),
    _chipIA('objetivo', d.objetivo, d.objetivoEf),
    _chipIA('tono', d.tono, d.tonoEf),
    _chipIA('extensión', d.extension, d.extensionEf),
    '',
    'DATOS',
    '  checkbox monto: ' + (d.checkboxMonto ? 'sí' : 'no') +
      '  ·  manual leído: ' + (d.montoManual > 0 ? '$' + d.montoManual : '—') +
      '  ·  dias: ' + (d.dias > 0 ? d.dias : '—'),
    '  al modelo: ' + (d.montoAlModelo || '—'),
    '',
    'PROMPT  (el que se mandó)',
    '  HUELLA: ' + _huellaIA(prompt) + '   <-- si dos generaciones la comparten, el chip no cambió nada',
    '  ' + prompt.length + ' caracteres · ' + prompt.split('\n').length + ' líneas · ' +
      bloques.length + ' bloques (' + new Set(bloques).size + ' distintos)',
    '  ' + [...new Set(bloques)].join(' '),
    '',
    'SORTEO  (lo que rotó esta vez)',
    '  ángulo:   ' + (mAng ? mAng[1].trim()
                   : (/ANGULO|ÁNGULO|apóyate/i.test(prompt) ? '(no reconocido — avisar)' : '(sin ángulo: extensión corta lo omite)')),
    '  palancas: ' + ((d.palancas || []).join(', ') || '—'),
    '  ejemplo:  ' + (mEj ? mEj[1].trim().slice(0, 70) + '…' : '—'),
    '',
    'GUARDRAIL',
    '  ' + (d.guardrail || '—'),
    '',
    'MENSAJE QUE SALIÓ',
    String(d.texto || '').trim(),
  ].join('\n');
}

// Copia o comparte. Mismo camino que el diagnóstico general de Ajustes.
window._ultimoDiagIA = '';
window.copiarDiagIA = async function(){
  const t = window._ultimoDiagIA;
  if(!t){ alert('Genera un mensaje primero: el diagnóstico se arma con él.'); return; }
  if(window.compartirTexto){ window.compartirTexto(t, 'Diagnóstico del mensaje'); return; }
  try{ await navigator.clipboard.writeText(t); alert('Diagnóstico copiado. Pégalo donde le escribas a Claude.'); }
  catch(e){ alert(t); }
};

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
      try{ r.turnos += (JSON.parse(raw)||[]).length; }catch(err){ window._traza && window._traza("ia-mensajes/diagnosticoHistorialIA", err); }
    }
  }catch(err){ window._traza && window._traza("ia-mensajes/diagnosticoHistorialIA", err); }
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
  }catch(err){ window._traza && window._traza("ia-mensajes/_iaVaciarHistoriales", err); }
  window.renderDiagnosticoHistorialIA();
  if(window.renderHistorialDirInfo) window.renderHistorialDirInfo();
  try{ renderHistorialNegInfo(); }catch(err){ window._traza && window._traza("ia-mensajes/_iaVaciarHistoriales", err); }
};
window.vaciarHistorialesIA = async function(){
  if(!(await window._confirmar('¿Borrar TODAS las conversaciones guardadas en este dispositivo?\n\nSolo se borra el contexto que usa la IA. Los mensajes ya enviados por WhatsApp y los datos de tus clientes no se tocan.'))) return;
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
const BUILD_IA = 'build 29-sep-E · v417 · Hoy, Cartera, la ficha, los avisos y los cobros pasan a Kotlin; los mensajes se revisan en el servidor';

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
// ── LAS DOS CIFRAS SE QUEDAN EN EL CLIENTE (v359) ────────────────────
// Hasta aquí el monto vivía SOLO en el almacén de ia-campos.js, que se
// vacía al recargar. La cabecera de aquel archivo dice que no se
// persiste a propósito, «para que un monto tecleado ayer no reaparezca
// mañana en el crédito de otra persona». Guardarlo EN EL REGISTRO DEL
// CLIENTE quita ese riesgo por construcción: la cifra de Rafael cuelga
// de Rafael y no puede migrar a nadie.
//
// Lo que sí sobrevive del riesgo es el tiempo: al cruzar su corte, el
// requerido salta —medido en la cartera real, de $760 a $1,696 en seis
// días— y una cifra vieja en un mensaje le dice al cliente una cantidad
// que ya no es la suya. Por eso viaja `pagoFecha` y por eso la pantalla
// no las repone solas cuando ya cruzó el corte (ver _msgPagosDelCliente
// en index.html). Sin fecha, esto sería una trampa con memoria.
//
// LA FECHA SE ARMA A MANO. `toLocaleDateString` da formatos distintos
// en JS y en Android para el mismo locale, y esta cadena se compara.
function _iaHoyISO(){
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}

function guardarPagosDelClienteIA(wk, requerido, sugerido){
  if(!wk) return;
  const c = window.DB && window.DB[wk];
  if(!c) return;
  const req = Math.round(Number(requerido)||0);
  const sug = Math.round(Number(sugerido)||0);
  if(req <= 0 && sug <= 0) return;              // nada que guardar
  const hoy = _iaHoyISO();
  // Sin cambio no se escribe: generar cuatro veces al mismo cliente no
  // tiene por qué costar cuatro escrituras a Firebase.
  if(Math.round(Number(c.pagoRequerido)||0) === req &&
     Math.round(Number(c.pagoSugerido)||0)  === sug &&
     String(c.pagoFecha||'') === hoy) return;
  const datos = { pagoRequerido: req, pagoSugerido: sug, pagoFecha: hoy };
  Object.assign(c, datos);                      // optimista: la ficha ya lo enseña
  if(!window.ref || !window.db || !window.update) return;
  // Sin await y con catch propio: el gestor está en la calle y un fallo
  // de red no puede detener el mensaje que ya se está escribiendo.
  Promise.resolve()
    .then(() => window.update(window.ref(window.db, 'clientes/' + wk), datos))
    .catch(err => { window._traza && window._traza('ia-mensajes/guardarPagos', err); });
}

function leerNumeroManualIA(id){
  // Delega en ia-campos.js. Antes leía el input directo, y ahí es donde
  // Android devuelve cadena vacía en silencio si se tecleó "1,500":
  // el mensaje salía sin monto sin que nadie se enterara. El almacén
  // guarda lo tecleado en cada tecla, así que aunque el input regrese
  // vacío el dato sigue estando.
  return campoNum(id);
}




// ── Estado y render del Panel v2 (mensaje normal) ──

// ── LAS OPCIONES, diseñadas desde cero para cómo piensa un gestor en la calle ──
// SITUACIÓN: qué es verdad ahora mismo. Cinco reales del día a día; visita/seguimiento/última
// reusan EN VIVO las instrucciones verificadas de ETAPAS_IA (zona intocable); "pasé y no
// estaba" y "promesa incumplida" son nuevas, con reglas legales propias.

// ── POR DEFECTO 'corto' DESDE v314 ────────────────────────────────
// 'normal' le enseñaba al modelo ejemplos de 5 a 7 párrafos separados
// por línea en blanco: en la pantalla del cliente eso no es un WhatsApp,
// es un comunicado. El chip sigue ahí para subir cuando haga falta.
const V2_DEF = { situacion:'visita', objetivo:'hoy', presion:'media', extension:'corto', fuente:'sin', monto:'', dias:'', contexto:'', telefono:'' };
let V2 = {...V2_DEF};
const _v2Dig = v => { const n=parseInt(String(v||'').replace(/[^\d]/g,''),10); return (isFinite(n)&&n>0)?n:0; };

function _v2ChipRow(items, campo, actual){
  return items.map(o=>`<button type="button" class="ia-tono-chip${o.v===actual?' active':''}"${o.off?' style="opacity:.4" onclick="void(0)"':` onclick="window.v2Set('${campo}','${o.v}')"`}>${o.l}</button>`).join('');
}
function _v2Lbl(t){ return `<label style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;display:block;margin:10px 0 6px">${t}</label>`; }
function _v2Inp(id,ph,val,extra){ return `<input id="${id}" type="text" ${extra||''} placeholder="${ph}" value="${String(val||'').replace(/"/g,'&quot;')}" oninput="window.v2SetInput('${id}',this)" style="width:100%;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;box-sizing:border-box">`; }

function _v2SitObj(){ return SITUACIONES_V2.find(x=>x.v===V2.situacion)||SITUACIONES_V2[0]; }
// ── LÍMITES QUE DECLARA CADA SITUACIÓN ────────────────────────────
// Antes esto era una condición cableada aquí para un solo caso. Ahora la
// situación dice cuál es su mínimo (presionMin, extensionMin) y qué
// objetivos no le aplican, y estas tres funciones lo hacen valer. Añadir
// una situación nueva ya no obliga a tocar el generador.
//
// El ajuste siempre SUBE, nunca baja: elegir algo por debajo del mínimo
// se corrige al mínimo, y el brief lo dice para que el gestor lo vea.
// Los valores REALES de PRESIONES_V2 son suave/media/alta. Decía 'firme'
// —el nombre que usa la lista vieja TONOS_IA— y por eso los TECHOS no
// hacían nada: 'alta' no aparecía en este arreglo, así que _v2Encajar la
// devolvía intacta. El piso sí funcionaba (suave sí estaba), lo que hizo
// el fallo aún más difícil de ver: la mitad del mecanismo servía.
const _ORDEN_PRESION = ['suave','media','alta'];
const _ORDEN_EXTENSION = ['corto','normal','largo'];

/**
 * Encaja un valor entre el mínimo y el máximo que declare la situación.
 * Hay techo además de piso porque los dos casos existen de verdad:
 *   · Piso — Último aviso y Notificación formal NECESITAN advertir; con
 *     presión suave saldría un documento solemne que no puede decir nada.
 *   · Techo — Seguimiento y "pasé y no estaba" NO SABEN si el cliente ya
 *     pagó. Un mensaje duro contra alguien que ya pagó no es solo
 *     incómodo: lo pierdes como contacto y bloquea el número.
 */
function _v2Encajar(valor, minimo, maximo, orden){
  let i = orden.indexOf(valor);
  if(i===-1) return valor;
  const j = minimo ? orden.indexOf(minimo) : -1;
  const k = maximo ? orden.indexOf(maximo) : -1;
  if(j!==-1 && i<j) i=j;
  if(k!==-1 && i>k) i=k;
  return orden[i];
}

function _v2PresionEf(){
  const sit=_v2SitObj();
  return _v2Encajar(V2.presion, sit.presionMin, sit.presionMax, _ORDEN_PRESION);
}

function _v2ExtensionEf(){
  const sit=_v2SitObj();
  return _v2Encajar(V2.extension, sit.extensionMin, sit.extensionMax, _ORDEN_EXTENSION);
}

/** Objetivos que sí aplican a la situación elegida. */
function _v2ObjetivosDisponibles(){
  const off = _v2SitObj().objetivosOff || [];
  const ok = OBJETIVOS_V2.filter(o=>off.indexOf(o.v)===-1);
  return ok.length ? ok : OBJETIVOS_V2;
}

function _v2ObjetivoEf(){
  const ok = _v2ObjetivosDisponibles();
  return ok.some(o=>o.v===V2.objetivo) ? V2.objetivo : ok[0].v;
}
function v2BriefTexto(){
  const c=window.DB[window._wk]||{};
  const esRuta=c.tipo==='ruta';
  const sit=_v2SitObj();
  const objEf=_v2ObjetivoEf();
  const ob=OBJETIVOS_V2.find(x=>x.v===objEf)||OBJETIVOS_V2[0];
  const prEf=_v2PresionEf();
  const pr=(PRESIONES_V2.find(x=>x.v===prEf)||{}).l||prEf;
  const exEf=_v2ExtensionEf();
  const ex=(EXTENSIONES_V2.find(x=>x.v===exEf)||{}).l||exEf;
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
  // Cada corrección se dice en el brief: un chip que se ve elegido pero no
  // se aplica es peor que no tenerlo.
  const notas=[];
  if(prEf!==V2.presion){
    const subio=_ORDEN_PRESION.indexOf(prEf) > _ORDEN_PRESION.indexOf(V2.presion);
    notas.push('presión'+(subio?'↑':'↓')+prEf+': '+(subio
      ? sit.l+' exige advertir'
      : sit.l+' no confirma el impago'));
  }
  if(exEf!==V2.extension){
    const subio=_ORDEN_EXTENSION.indexOf(exEf) > _ORDEN_EXTENSION.indexOf(V2.extension);
    notas.push('extensión'+(subio?'↑':'↓')+exEf+(subio?': el formato no cabe en menos':''));
  }
  if(objEf!==V2.objetivo) notas.push('objetivo→'+ob.l+': el elegido no aplica aquí');
  if(sit.perfilOff) notas.push('sin ajuste por historial de pago');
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
    // v312: la fila del OBJETIVO se retiró. No llegaba al prompt por
    // ningún camino vivo: `cierreInstr` es inalcanzable tras el sorteo de
    // peticiones, y `solInstr` solo se lee con variante:'v2', que ninguna
    // pantalla manda. `_v2ObjetivosDisponibles` y `_v2ObjetivoEf` se
    // conservan: los usa el aviso de veto de más abajo.
    _v2Lbl('Presión')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${_v2ChipRow(PRESIONES_V2.map(x=>({v:x.v,l:x.l})),'presion',V2.presion)}</div>`+
    _v2Lbl('Extensión')+`<div style="display:flex;flex-wrap:wrap;gap:6px">${_v2ChipRow(EXTENSIONES_V2.map(x=>({v:x.v,l:x.l})),'extension',V2.extension)}</div>`+
    _v2Lbl('Cifras — ¿de dónde salen?')+`<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">${_v2ChipRow(fuentes,'fuente',V2.fuente)}</div>`+
    (V2.fuente==='pax' ? `<div style="display:flex;gap:8px;margin-bottom:6px"><div style="flex:1">${_v2Inp('ia2-monto','Monto en atraso $ (del PAX)',V2.monto,'inputmode="numeric"')}</div><div style="flex:1">${_v2Inp('ia2-dias','Días de atraso (del PAX)',V2.dias,'inputmode="numeric"')}</div></div><div style="font-size:11px;color:var(--muted);margin-bottom:6px">Escribe EXACTAMENTE lo que muestra el dispositivo oficial.${!sit.diasOk?' En esta situación los días se omiten (no se afirma el impago).':''}</div>` : '')+
    _v2Lbl('Contexto de campo (opcional)')+`<textarea id="ia2-contexto" rows="2" placeholder="Lo que sabes de este caso: &quot;me dijo que cobra el viernes&quot;, &quot;es la tercera visita&quot;, &quot;su esposa dice que no vive ahí&quot;…" oninput="window.v2SetInput('ia2-contexto',this)" style="width:100%;padding:9px 12px;border-radius:8px;border:2px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;font-family:'Inter',sans-serif;outline:none;resize:vertical;box-sizing:border-box">${String(V2.contexto||'').replace(/</g,'&lt;')}</textarea>`+
    _v2Lbl('Teléfonos a incluir (opcional)')+_v2Inp('ia2-telefono','Teléfono(s) de contacto',V2.telefono,'')+
    `<div id="ia2-brief" style="margin-top:12px;padding:8px 10px;border-radius:8px;background:var(--bg);border:1px dashed var(--line);font-size:11px;color:var(--muted);font-family:'DM Mono',monospace"></div>`;
  v2ActualizarBrief();
  camposRestaurar();   // el input recién pintado está vacío; el almacén sí tiene lo tecleado
  }catch(e){ console.error('[ConvAU renderPanelV2]', e); }
}
window.v2Set = function(campo, valor){ V2[campo]=valor; renderPanelV2(); }; // regla de oro: JAMÁS toca otro campo
window.v2SetInput = function(id, el){
  const mapa={'ia2-monto':'monto','ia2-dias':'dias','ia2-telefono':'telefono','ia2-contexto':'contexto'};
  const k=mapa[id]; if(!k) return;
  V2[k]=el.value; v2ActualizarBrief(); // sin re-render: el input no pierde el foco
};


// ── Generador del Panel v2 ──
// ── AQUÍ VIVÍA window.generarMensajeIAv2 (v253: retirado) ──────────
// 198 líneas que NUNCA se ejecutaron. Aparecía dos veces en todo el
// repo: en un comentario y en su propia definición. No estaba en
// _MSG_SALIDA de la pantalla nativa, ni en ningún onclick del HTML, ni
// lo llamaba Kotlin.
//
// La intención está escrita más arriba —"generarMensajeIA despacha al
// panel activo"— y ese despacho nunca se cableó: el vivo no menciona
// _iaPanelV2 ni una sola vez.
//
// SE RETIRA POR LO QUE COSTABA, no por ocupar sitio. Se llamaba casi
// igual que el vivo y pedía al servidor otra variante ('v2' contra
// 'ficha', con 'largo' en vez de 'detallado'), así que era el candidato
// natural a modificar cuando un mensaje salía mal — y modificarlo no
// cambiaba nada. No se restaura sin cablear antes su despacho.

// ══════════════════════════════════════════════════════════════════════
// MOTOR DE PROMPT V2 (usado por el Panel v2 siempre, y por el Panel v1 cuando su selector
// "Motor del prompt" está en v2). ZONA INTOCABLE: [LÍMITES], consecuencias, instrucciones de
// ETAPAS_IA y fórmulas prohibidas son textuales de v1. Si editas los LÍMITES de v1, replica
// el cambio en LIMITES_V2_IA.
// ══════════════════════════════════════════════════════════════════════
// El interruptor "Motor de prompt" se retiró: ya no hay dos motores que
// elegir. Apuntaba además a un contenedor que nunca se llenaba, así que
// en la pantalla nativa salía como un control vacío.
(function(){ const t=document.getElementById('ia-build-tag'); if(t) t.textContent='· '+BUILD_IA; })(); // si NO ves este build en pantalla, corre un archivo viejo (caché)
// La fila "Versión instalada" de Ajustes estaba escrita a mano en el HTML y se
// quedó congelada en v67 durante quince entregas: dejó de ser un dato y pasó a
// ser una mentira que costó tiempo de diagnóstico. Ahora la pinta el build real.
(function(){ const v=document.getElementById('ar-version-sub'); if(v) v.textContent=BUILD_IA; })();







// ══════════════════════════════════════════════════════════════════
// GENERADOR ÚNICO DE COBRANZA
// ══════════════════════════════════════════════════════════════════
// Antes había dos: dos paneles y dos textos de prompt, con un
// interruptor que dejó de ser visible cuando la pantalla Mensaje pasó a
// nativa. El resultado fue que durante meses corrió siempre el motor
// más pobre, sin que nadie pudiera elegir.
//
// Ahora hay uno solo, con el ensamblador que sí trae brief, esqueleto
// de estructura, contraejemplo y checklist final.
//
// Qué cambió en los controles:
//   · SITUACIÓN sustituye a ETAPA — pasa de 3 a 5 y gana dos casos
//     reales de campo: "pasé y no estaba" y "promesa incumplida".
//   · PRESIÓN sustituye a TONO. No son lo mismo: además de la voz,
//     la presión decide si el mensaje PUEDE mencionar consecuencias
//     (suave: ninguna; media: una; alta: dos). El tono solo describía
//     el registro. Los cuatro tonos viejos mapean a los tres niveles.
//   · OBJETIVO es nuevo: define qué pide el cierre.
//   · ALTERNATIVA sigue siendo del gestor, con sus cinco opciones —
//     PAX es quien autoriza, así que no se deduce sola.
// ══════════════════════════════════════════════════════════════════
// PUENTE DE OPCIONES PARA LA PANTALLA NATIVA
// ══════════════════════════════════════════════════════════════════
// Hasta ahora la Activity de Mensaje leía sus chips del DOM: una
// función pintaba <button onclick="window.setEtapaIA('visita')"> en un
// div oculto, y _msgChipsDom volvía a sacar el valor de ahí con una
// expresión regular sobre el atributo onclick.
//
// Eso es frágil por donde se le mire: el dato viaja tabla -> HTML ->
// regex -> esquema, y cualquier cambio en cómo se pinta el botón rompe
// la lectura en silencio. Peor aún, ata la pantalla nativa a que el
// WebView exista y tenga esos div escondidos, que es justo lo contrario
// de a dónde va el proyecto.
//
// Esto entrega la tabla directo. Mismo contenido, sin el rodeo.
// ── LOS CHIPS QUE NO APLICAN NO SE PINTAN ──────────────────────────
// Los chips nativos no saben dibujarse apagados —eso vive en Kotlin y
// costaría una compilación a ciegas—, así que la lista llega ya filtrada.
//
// El caso real: "No sé si ya pagó" tiene vetado "Que pague hoy", porque su
// premisa es que el gestor NO constató el impago. Antes el chip se pintaba,
// el gestor lo tocaba, y el árbitro lo cambiaba en silencio al generar. Un
// control que se ve elegido y no se aplica es peor que no tenerlo.
//
// Se filtra con el MISMO árbitro que arma el prompt: si algún día divergen,
// divergen los dos a la vez y no se puede pintar una cosa y mandar otra.
function _iaObjetivosDe(etapa){
  return resolverSituacionV2({etapa}).objetivosDisponibles;
}

/**
 * @param {string} [etapa] situación desde la que filtrar. La ficha no la
 *        pasa (usa la suya); el número libre SÍ, porque su situación vive
 *        en _msgLibre y no en _iaEtapa. Sin el parámetro, el número libre
 *        pintaba los objetivos de la ficha.
 */
window._iaOpcionesCobrar = function(etapa){
  const _et = etapa || _iaEtapa;
  const par = t => t.map(o => ({v:o.v, l:o.l}));
  return {
    opciones: {
      etapa:     par(SITUACIONES_UNIFICADAS_V2),
      objetivo:  par(_iaObjetivosDe(_et)),
      tono:      par(PRESIONES_V2),
      solucion:  par(SOLUCIONES_IA),
      extension: par(EXTENSIONES_IA),
      relacion:  par(RELACIONES_V2),
      // Tabla corta y local: no sale de un pool del motor porque no es
      // una opción de redacción, es qué dato se manda.
      cifra:     [{v:'requerido', l:'Requerido'}, {v:'sugerido', l:'Sugerido'}]
    },
    valores: {
      // El objetivo va YA encajado: si el guardado no aplica a la situación
      // actual, la pantalla debe enseñar el que de verdad se va a usar.
      etapa:_et, objetivo:resolverSituacionV2({etapa:_et, objetivo:_iaObjetivo}).objetivoEf, tono:_iaTono,
      solucion:_iaSolucion, extension:_iaExtension, monto:_iaIncluirMonto,
      relacion:_iaRelacion, cifra:_iaCifra
    }
  };
};

window.generarMensajeIA = async function(){
  const c=window.DB[window._wk]; if(!c) return;
  const btn=document.getElementById('ia-generar-btn');
  const telefono=campoTexto('ia-telefono').trim();

  // ── LOS TOPES DE LA SITUACIÓN, TAMBIÉN AQUÍ ─────────────────────
  // Este camino NO pasaba por el árbitro. Lo aplicaban el servidor y
  // Mensajes Directos, pero no la ficha — que es la pantalla más usada.
  // El resultado era que el MISMO mensaje salía distinto según quién
  // hubiera contestado: por el servidor con la presión corregida, por el
  // teléfono con la presión cruda. Un fallo invisible, porque los dos
  // caminos producen un mensaje plausible.
  //
  // Con diez situaciones era un fallo repartido. Con tres, dos de ellas
  // declaran topes ("No sé si ya pagó" techo de presión y veto de
  // objetivo; "Notificación formal" piso de presión y de extensión), así
  // que era la mayoría de la pantalla.
  //
  // El etapaObj sale del árbitro y no se arma a mano: armado a mano se
  // quedaba sin `formulasPermitidas` ni `voz`, que son las que dejan a la
  // notificación usar "Atentamente" sin pelearse con las fórmulas
  // prohibidas.
  const _arb = resolverSituacionV2({
    etapa:_iaEtapa, objetivo:_iaObjetivo, presion:_iaTono, extension:_iaExtension
  });
  const sit = _arb.sit;
  const pres = PRESIONES_V2.find(x=>x.v===_arb.presionEf) || PRESIONES_V2[1];
  const obj = OBJETIVOS_V2.find(x=>x.v===_arb.objetivoEf) || OBJETIVOS_V2[0];

  const etapaObj=_arb.etapaObj;
  const tonoObj={v:'presion-'+pres.v, l:pres.l, instr:pres.tono};
  let solucionObj=SOLUCIONES_IA.find(s=>s.v===_iaSolucion) || SOLUCIONES_IA[0];
  let solucionEf=_iaSolucion;

  const lineasCustom=campoNum('ia-lineas-custom');
  let extensionInstr;
  if(lineasCustom && lineasCustom>0){
    extensionInstr=`El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom===1?'':'s'} (ni más ni menos).`;
  } else {
    // La extensión EFECTIVA, no la elegida: la notificación formal declara
    // piso 'largo' y su formato obligatorio (título, "C. Nombre",
    // "Presente.", firma) se come cuatro líneas antes de decir nada.
    // extensionDeV2 traduce entre los dos nombres del mismo escalón.
    const extObj=extensionDeV2(EXTENSIONES_IA, _arb.extensionEf);
    extensionInstr=`El mensaje debe tener ${extObj ? extObj.instr : '4 a 6 líneas'}.`;
  }
  // Misma omisión que tenía el servidor: sin esto, 'detallado' pedía de 8 a
  // 12 líneas y se le enseñaba un ejemplo de 4.
  const esLargoFicha = (lineasCustom>0) ? (lineasCustom>=7)
    : (_arb.extensionEf==='detallado' || _arb.extensionEf==='largo');

  const cuotaNum=Math.round(c.cuotaSemanal||0);
  const pagosHechos=c.pagosRealizados||0;
  // Saldo blindado: 0 para ruta o datos incompletos (nunca NaN). El manual manda si viene.
  const montoManual=leerNumeroManualIA('ia-monto-manual');
  const atrasoManual=leerNumeroManualIA('ia-atraso-manual');
  const sugeridoManual=leerNumeroManualIA('ia-pago-sugerido');
  const saldoNum = montoManual>0 ? montoManual : calcularSaldoConvenioIA(c);
  // ── LA PROPUESTA EXIGE LAS DOS COSAS ──────────────────────────────
  // El chip en 'sugerido' Y una cifra capturada. Con el chip puesto y el
  // campo vacío NO se cae al atraso en silencio: eso mandaría el mensaje
  // de siempre mientras la pantalla dice que va la propuesta. Se avisa
  // abajo, en las precondiciones.
  // Y la situacion tiene que permitirlo: la notificacion formal esta
  // escrita entera —ejemplos incluidos— alrededor de que la cantidad la
  // determina el deudor. Lo decide propuestaPermitidaIA, en ia-nucleo.js,
  // para que el servidor y el telefono no tengan dos copias de la regla.
  const montoPropuesto = (_iaCifra==='sugerido' && sugeridoManual>0
                          && propuestaPermitidaIA(_iaEtapa)) ? sugeridoManual : 0;
  // Se guarda lo CAPTURADO, no lo que acabó viajando: el requerido sigue
  // siendo el requerido aunque hoy se haya mandado la propuesta.
  guardarPagosDelClienteIA(window._wk, montoManual, sugeridoManual);
  // Flag EFECTIVO: checkbox encendido Y monto real que mostrar. Ruta sin manual → nunca hay monto.
  // El respaldo del teléfono usa el MISMO árbitro que el servidor. Si
  // decidiera por su cuenta, un fallo de red devolvería la cifra sin que
  // nadie lo notara — que es como los mensajes viejos volverían a salir.
  let incluirMontoEfectivo = _iaIncluirMonto && cifraPermitidaIA(_iaEtapa); // gobierna TODAS las cifras; con saldo 0 el builder simplemente no emite monto
  // Días de atraso: solo del campo manual (lo que trae el PAX), y nunca
  // en 'seguimiento' (esa etapa no afirma el impago). Hasta v388 este
  // campo se llamaba "semanas" y se convertía ×7 más abajo; ya viene en
  // DÍAS, igual que el de Directos (ia-directos.js) y el del panel de
  // envío — los tres leen la misma pantalla del PAX. Ver el comentario
  // largo en armar-prompt.mjs.
  let diasEfectivos = (_iaEtapa!=='seguimiento' && !_arb.sit.sinDias && atrasoManual>0) ? atrasoManual : 0;
  const nombreGestor=(localStorage.getItem('nombreGestor')||'').trim();
  const telControlaMx=(localStorage.getItem('telControlaMx')||'').trim();
  const telGestorFirma=(localStorage.getItem('telGestor')||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // La hora límite la pedía ÚNICAMENTE "último aviso" (sit.hora), la única
  // situación que la declaraba. Retirada esa situación en v297, ninguna la
  // pide: ni visita, ni seguimiento, ni la notificación formal —cuyo único
  // plazo legítimo es el vencimiento de la oferta del PAX, que no es una
  // hora del día. Se deja la variable, vacía, porque el constructor la
  // recibe y una situación futura puede volver a levantar sit.hora.
  const horaLimiteLinea = '';

  // Quien decide si el mensaje puede advertir algo es la PRESIÓN, no la
  // situación: en 'suave' está prohibido mencionar moratorios, buró o
  // acciones legales aunque la situación sea un último aviso.
  //
  // Y no basta con mandar el bloque vacío. La instrucción de la
  // situación "último aviso" dice literalmente "apóyate ÚNICAMENTE en
  // las consecuencias listadas en [CONSECUENCIAS PERMITIDAS]". Con
  // presión suave esa sección no existe, así que el modelo recibía dos
  // órdenes contrarias y una referencia a una sección ausente. En vez
  // de dejar el hueco, se declara la ausencia y se dice qué gana.
  // v386: obtenerConsecuenciasIA ahora escalona 'notificacion'/'ultima' por
  // días de atraso (ver la constante y el comentario en ia-nucleo.js).
  // diasEfectivos ya está en DÍAS —ver el comentario de arriba—, así que
  // esta vez es directo, sin ×7. Antes de v389 aquí se convertía de
  // semanas; convertir una segunda vez habría vuelto a inflar el atraso
  // que el modelo le describe al cliente, el mismo error ya documentado
  // en construirBloqueDatosIA y en armar-prompt.mjs.
  const _diasParaRiesgo = diasEfectivos>0 ? diasEfectivos : 0;
  const bloqueConsecuencias = pres.consecOn
    ? obtenerConsecuenciasIA(sit.consec, _diasParaRiesgo)
    : SIN_CONSECUENCIAS_V2;   // era una copia literal de la constante; dos copias es una que se queda vieja
  const perfilPago = window.calidadPago(c); // solo calibra comunicación — nunca montos ni condiciones
  const bloqueAvance = obtenerBloqueAvanceIA(c, incluirMontoEfectivo);
  const bloqueNoRepetir = obtenerBloqueNoRepetirIA(window._wk, _iaEtapa);
  // Los últimos cuatro mensajes a ESTA persona, de la situación que sean.
  // La ficha ni los calculaba: solo mandaba el último de esta situación.
  //
  // ── Y "ESTA PERSONA" NO SIEMPRE ES EL CLIENTE (v325) ─────────────
  // En un recado el destinatario es la referencia, así que la memoria
  // tiene que colgar de SU teléfono. Con la clave del deudor pasaban
  // las dos cosas a la vez, y las dos mal:
  //   · el recado veía los mensajes de cobranza del titular y se creía
  //     un segundo contacto, así que se presentaba en menos palabras a
  //     alguien que no lo había leído nunca;
  //   · y al revés, el recado quedaba guardado en el expediente del
  //     deudor, de donde sale el bloque de "lo que ya le escribiste".
  // Sin teléfono de referencia todavía, va vacío: es el mismo fallo
  // hacia el lado caro que ya declara el constructor —identificarse de
  // más cuesta un renglón, identificarse de menos cuesta el recado.
  const _claveRecado = _iaEsRecado()
    ? (_iaRefTel().length===10 ? 'tel:'+_iaRefTel() : '')
    : claveHistorialIA(window._wk);
  const bloqueMisMensajes = _claveRecado ? obtenerBloqueMisMensajesIA(_claveRecado) : '';
  // ── EL RECADO ROTA EN SU PROPIO CAJÓN, Y ES GLOBAL (v327) ────────
  // `window._wk` es la clave del CLIENTE. Para el recado eso está mal
  // por los dos lados: lee ángulos gastados del deudor —que no son de
  // este pool y nunca casan, o sea filtro muerto— y guarda los del
  // recado encima de los del deudor.
  //
  // Y va sin clave de persona A PROPÓSITO. Lo que se reportó desde la
  // calle no es que el mismo recado salga igual dos veces: es que los
  // recados a personas DISTINTAS salen iguales entre sí. Una memoria
  // por referencia no arregla eso; una sola bolsa para todos los
  // recados, sí.
  const _claveVarRecado = 'recado';
  const palancasGastadas = leerPalancasGastadasIA(
    _iaEsRecado() ? _claveVarRecado : window._wk);
  // ── ESPACIO PROPIO PARA EL RECADO (v326) ─────────────────────────
  // 'ficha' guarda las aperturas de los mensajes al DEUDOR. Un recado
  // no puede leer de ahí —abre de otra manera y por otro motivo, así
  // que esas fórmulas no le dicen nada— ni escribir ahí, que fue por
  // lo que en v325 se apagó su registro del todo. Lo que faltaba no era
  // apagarlo: era darle su propio cajón. La función ya lo admite, el
  // primer parámetro ES el espacio.
  const bloqueVariedadF = bloqueVariedadIA(_iaEsRecado() ? 'recado' : 'ficha');
  // ── SE CALCULABAN Y SE TIRABAN ───────────────────────────────────
  // semillaVariabilidad, bloqueFewShot, bloquePerfil, bloqueArgumentos y
  // los dos estilos se armaban aqui y NO se pasaban: construirSystemPromptV2IA
  // los sortea por dentro desde que se unifico el motor. Se quitan porque
  // leer el codigo y creer que esas lineas hacen algo es lo que hizo perder
  // una semana ampliando pools que no llegaban al prompt.
  //
  // ── EL ACUERDO PREVIO ESTABA CABLEADO A LOS DOS EXTREMOS Y SIN CABLE ──
  // acuerdoIncumplidoIA existia, construirBloqueAcuerdoIA existia, el
  // servidor tenia su ranura (`opciones.acuerdo`) y el constructor su
  // parametro. Nadie los unia: ni la ficha lo calculaba ni lo mandaba, asi
  // que `bloqueAcuerdo` era '' en el 100% de los mensajes. Un compromiso
  // incumplido de los ultimos 30 dias es el mejor motivo que hay para pedir
  // fecha nueva, y no se estaba usando.
  const _acuerdo = (incluirMontoEfectivo && window.acuerdoIncumplidoIA)
    ? window.acuerdoIncumplidoIA(window._wk) : null;
  const bloqueAcuerdoF = (_acuerdo && _acuerdo.fechaTxt)
    ? construirBloqueAcuerdoIA({fechaTxt:String(_acuerdo.fechaTxt), montoTxt:String(_acuerdo.montoTxt||'')})
    : '';
  // ── EL RECADO NO RECIBE EL EXPEDIENTE ──────────────────────
  // construirBloqueDatosIA manda numero_cliente, dia_pago, cuota_semanal
  // y monto_en_atraso. A una referencia no se le puede decir ninguno de
  // los cuatro, y un dato que viaja es un dato que el modelo puede
  // escribir por accidente. Se le da otro bloque, no el mismo con
  // prohibiciones encima.
  const _esRecado = _iaEsRecado();
  const _refNombre = _iaRefNombre();
  const _refContexto = _esRecado ? _iaRefContexto() : '';
  const bloqueDatos = _esRecado
    ? construirBloqueDatosRecadoIA(c, firmaTelLinea, nombreGestor, _refNombre)
    : construirBloqueDatosIA(c, cuotaNum, saldoNum, telefono, nombreGestor, incluirMontoEfectivo, diasEfectivos, 'dias', montoPropuesto);

  const systemPrompt = construirSystemPromptV2IA({
    etapaObj, tonoObj, solucionObj, extensionInstr, horaLimiteLinea,
    nombreGestor, firmaTelLinea, incluirMonto:incluirMontoEfectivo,
    perfilPago: _arb.perfilOff ? null : perfilPago,
    bloqueConsecuencias, bloqueAvance, bloqueNoRepetir,
    bloqueContexto:_iaContextoBloque(), oferta:_iaOferta, montoPropuesto,
    bloqueVariedad:bloqueVariedadF,
    bloqueAcuerdo:bloqueAcuerdoF,
    bloqueMisMensajes, palancasGastadas,
    // La notificación formal declara perfilOff: un documento no se calibra
    // por si el cliente suele pagar puntual. Se respetaba en el servidor y
    // no aquí.
    cierreInstr:obj.cierre,
    esLargo:esLargoFicha,
    // v323: con 'referencia' esto sale por la puerta temprana del
    // constructor y nada de lo de arriba se usa. Ver
    // construirPromptRecadoRefIA.
    relacion:_iaRelacion,
    // v325: quién recibe el recado. Vacío = el constructor mantiene su
    // regla de "no sabes su nombre", que es lo correcto cuando de
    // verdad no se sabe. Se manda SIEMPRE, no solo en recado: el
    // constructor lo ignora en cualquier otro camino y así no hay una
    // segunda condición que se pueda quedar atrás.
    nombreRef:_refNombre,
    // v327: los detalles del recado. Se manda el TEXTO CRUDO y lo
    // clasifica el constructor, que es el mismo módulo que corre en el
    // servidor: así el teléfono y Netlify sacan las mismas señales de
    // la misma nota. Clasificar aquí y mandar el resultado sería la
    // segunda copia de la regla esperando a desincronizarse.
    notaRecado:_refContexto,
    sinCuenta:!String(c.numCliente||'').trim()
  });

  // Se guardan JUSTO después de armar, no al recibir la respuesta: si el
  // gestor cancela o el modelo falla, esas palancas ya se le enseñaron al
  // cliente en el intento y conviene que roten igual.
  guardarPalancasGastadasIA(_esRecado ? _claveVarRecado : window._wk,
                            construirSystemPromptV2IA.ultimasPalancas || []);

  const userPrompt = bloqueDatos;
  console.log('[ConvAU IA] situacion='+_iaEtapa+' presion='+_iaTono+' objetivo='+_iaObjetivo+' incluirMonto=', _iaIncluirMonto, 'efectivo=', incluirMontoEfectivo, 'saldo=', saldoNum, 'dias=', diasEfectivos); console.log('[ConvAU IA] systemPrompt:\n'+systemPrompt); console.log('[ConvAU IA] userPrompt:\n'+userPrompt); // diagnóstico: ver EXACTAMENTE qué se envió

  btn.disabled=true; const txtOriginal=btn.textContent; btn.textContent='⏳ Generando…';
  try{
    // ── SERVIDOR PRIMERO, TELÉFONO COMO RESPALDO ──────────────────
    // La función de Netlify arma el prompt con el MISMO ia-nucleo.js
    // que acaba de correr aquí arriba, y llama a Gemini en el mismo
    // viaje. Que se arme allá es lo que permite corregir una redacción
    // legal con un despliegue, en vez de con un APK que los tres
    // gestores tienen que instalar.
    //
    // UN SOLO VIAJE DE RED, igual que antes: pedir el prompt y luego
    // llamar a Gemini por separado habría duplicado las oportunidades
    // de que algo se corte en la calle.
    //
    // Si el servidor no contesta —sin señal, caído, lento— se sigue con
    // el camino de siempre, que ya está armado aquí arriba y nunca ha
    // dejado de funcionar. Nadie se queda sin mensaje por un problema
    // de infraestructura.
    // modeloUsado: el servidor ya devolvía qué modelo escribió el mensaje
    // y nadie lo leía. Sin ese dato no había forma de saber desde la app
    // que TODO lo redactaba el Lite.
    let data=null, lastErr=null, viaServidor=false, modeloUsado='';
    // Los prompts REALES con los que se genero, cuando contesto el servidor.
    let _srvSys='', _srvUser='';
    // El texto ya revisado por el servidor (v417). null = se revisa aquí.
    let _srvFinal=null;
    try{
      const ctrl = new AbortController();
      const reloj = setTimeout(()=>ctrl.abort(), 12000);   // 12 s y se arma aquí
      const resS = await fetch(ARMAR_PROMPT_URL, {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:ctrl.signal,
        body: JSON.stringify({
          cliente: c,
          opciones: {
            // Ya arbitrado. El servidor lo vuelve a arbitrar —encajar dos
            // veces da lo mismo— pero así los dos caminos parten del mismo
            // sitio y el diagnóstico de abajo no miente sobre lo enviado.
            etapa:_iaEtapa, objetivo:_arb.objetivoEf, tono:_arb.presionEf,
            solucion:_iaSolucion, extension:_arb.extensionEf,
            relacion:_iaRelacion, sinCuenta:!String(c.numCliente||'').trim(),
            // EL SERVIDOR ES EL CAMINO NORMAL, no el respaldo. Sin esta
            // línea el recado salía sin el nombre justo en el 99% de las
            // veces —cuando el servidor contesta— y solo aparecía cuando
            // fallaba la red. Y hay un segundo daño encima: la segunda
            // vuelta del guardrail se pide con el prompt del servidor,
            // así que corregiría el mensaje contra unas instrucciones y
            // se habría escrito con otras.
            nombreRef:_refNombre,
            // EL SERVIDOR ES EL CAMINO NORMAL. Sin esta línea el campo
            // nuevo solo haría algo cuando fallara la red, que es la
            // forma más cara que hay de que una función parezca rota.
            notaRecado:_refContexto,
            lineas: (lineasCustom>0?lineasCustom:0),
            incluirMonto: incluirMontoEfectivo,
            montoManual, atraso: diasEfectivos,
            // EL SERVIDOR ES EL CAMINO NORMAL, no el respaldo. Sin esta
            // línea el chip solo haría algo cuando fallara la red — y el
            // gestor vería la propuesta puesta en pantalla mientras al
            // cliente le llega el mensaje del atraso.
            montoPropuesto,
            perfil: perfilPago, contexto: _iaContexto, oferta: _iaOferta,
            // Ya resuelto desde aqui: el servidor no lee /compromisos, y
            // decidir alli que acuerdo cuenta seria una segunda copia de la
            // regla esperando a desincronizarse.
            acuerdo: _acuerdo || null,
            telefono, nombreGestor, firmaTel: firmaTelLinea,
            horaLimite: horaLimiteLinea
          },
          memoria: { noRepetir: bloqueNoRepetir, variedad: bloqueVariedadF,
                     misMensajes: bloqueMisMensajes, palancasGastadas },
          ...pedirFinalIA()
        })
      });
      clearTimeout(reloj);
      const js = await resS.json();
      if(js && js.gemini && !js.gemini.error){
        data = js.gemini; viaServidor = true; modeloUsado = js.modelo||'';
        // ── EL PROMPT QUE DE VERDAD ESCRIBIO EL MENSAJE ──────────
        // El servidor devuelve siempre systemPrompt y userPrompt, con o sin
        // error, y nadie los leia. La segunda vuelta del guardrail se pedia
        // SIEMPRE con el prompt armado aqui en el telefono — aunque el
        // mensaje lo hubiera escrito el servidor con otro. Corregir un texto
        // contra instrucciones distintas de las que lo produjeron es como
        // corregirle a otro: cualquier divergencia entre los dos caminos se
        // convierte ahi en una correccion equivocada, y se paga.
        if(typeof js.systemPrompt === 'string' && js.systemPrompt) _srvSys = js.systemPrompt;
        if(typeof js.userPrompt === 'string' && js.userPrompt) _srvUser = js.userPrompt;
        // El servidor es el camino normal. Si solo guardara las palancas el
        // respaldo del teléfono, la rotación no tendría memoria en
        // producción — justo el fallo que esto corrige.
        if(Array.isArray(js.palancas))
          guardarPalancasGastadasIA(_esRecado ? _claveVarRecado : window._wk, js.palancas);
        _srvFinal = await finalDelServidorIA(js);
      }
      else if(js && js.gemini && js.gemini.error) lastErr = js.gemini.error;
      else if(js && js.error) lastErr = js.error;
    }catch(e){
      lastErr = {message:'servidor: '+String((e && e.message) || e)};
    }

    const MODELOS=MODELOS_REDACCION;
    for(const modelo of (data ? [] : MODELOS)){
      try{
        // Los parámetros salen de la tabla de ia-nucleo.js, no de aquí: el
        // servidor llama a la misma función con el mismo `tipo`, así que no
        // pueden separarse. Ver PERFILES_GENERACION_IA para el porqué de
        // cada valor (y por qué topK sigue fuera desde v245).
        const genCfg = configGeneracionIA('cobranza', modelo);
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
        data=json; modeloUsado=modelo; break;
      }catch(e){ lastErr={message:String(e)}; continue; }
    }
    if(!data) throw new Error((lastErr&&lastErr.message)||'Todos los modelos fallaron.');
    if(data.error) throw new Error(data.error.message||'Error de la API.');

    // Concatenar TODOS los parts que no sean 'thought': con gemini-3 el pensamiento puede
    // ocupar parts[0] y dejar el texto visible en posiciones posteriores (lección ya
    // aplicada en Mensajes Directos; aquí faltaba portarla).
    // El orden importa, y estaba al reves: el throw por texto vacio iba
    // ANTES de mirar finishReason, asi que el aviso de corte por tokens
    // no se ejecutaba NUNCA en el caso grave (sin texto) y solo salia en
    // el leve (texto a medias). leerRespuestaIA mira primero POR QUE no
    // hay texto. Y un bloqueo del filtro, que antes llegaba como
    // "Respuesta vacia, intenta de nuevo", ahora se llama por su nombre.
    const _r=leerRespuestaIA(data);
    // Con el texto del servidor, la memoria se alimenta con lo que escribió
    // la PRIMERA vuelta (textoPrimero), igual que aquí: se guarda el crudo,
    // no el corregido.
    let texto=_srvFinal ? _srvFinal.textoPrimero : _r.texto;
    if(!texto) throw new Error(_r.motivo);

    // Si el modelo se queda sin presupuesto, el texto llega cortado a media frase.
    if(_srvFinal ? _srvFinal.cortado : _r.cortado){
      window._iaAvisar('⚠️ El mensaje se cortó por límite de tokens. Revísalo y complétalo antes de enviar, o genera de nuevo con una extensión más corta.');
    }
    // ── CADA MENSAJE ALIMENTA SU PROPIA MEMORIA (v326) ────────────
    // guardarPrevMsgIA alimenta el "no repitas lo de la vez pasada" del
    // deudor: ahí un recado no pinta nada y sigue fuera. Pero la
    // memoria de aperturas SÍ le hace falta —es lo que evita que dos
    // recados seguidos a personas distintas abran igual—, solo que en
    // su propio cajón.
    //
    // En v325 esto se apagó entero, y fue media corrección: sacarlo de
    // 'ficha' era lo correcto, dejarlo sin espacio propio fue quitarle
    // la única memoria que podía tener.
    if(_esRecado){
      variedadRegistrarIA('recado', texto);
    } else {
      guardarPrevMsgIA(window._wk, _iaEtapa, texto); // memoria anti-repetición por cliente+etapa
      variedadRegistrarIA('ficha', texto); // memoria GLOBAL de aperturas/cierres (entre clientes)
    }
    // El guardrail ya no solo avisa: si hay fallo crítico se pide el
    // mensaje UNA vez más, diciéndole al modelo qué rompió. Si la
    // segunda tampoco pasa, se entrega igual y marcada — el gestor
    // está en la calle y sin mensaje es peor que con observación.
    // relacion: enciende la regla del recado. Y en recado las ÚNICAS
    // cifras admitidas son los teléfonos de contacto — se declaran para
    // que el propio vCifras marque cualquier otra, que es más estricto
    // que apagarlo y más barato que una lista nueva.
    const _cifrasRecado = cifrasAutorizadasIA(firmaTelLinea, telefono);
    // v417: si el servidor ya revisó —con estas mismas opciones, ver
    // recetaDelTelefono en armar-prompt.mjs—, se usa su resultado. Si no,
    // la revisión de siempre, aquí.
    const _rev = _srvFinal ? revisionDelServidorIA(_srvFinal) : await revisarYCorregirIA(texto, {contexto:'mensajes', relacion:_iaRelacion, situacion:_iaEtapa,
                                       permitirCifras: _esRecado ? _cifrasRecado.length>0
                                                                 : (incluirMontoEfectivo || !!String(_iaOferta||'').trim()),
                                       notaOferta:_esRecado?'':_iaOferta, lineasEsperadas:(lineasCustom&&lineasCustom>0)?lineasCustom:0,
                                       cifrasEsperadas: _esRecado ? _cifrasRecado : cifrasAutorizadasIA(saldoNum, cuotaNum, montoManual, diasEfectivos, c && c.numCliente,
                                       // La propuesta la ORDENA escribir la [LEY] de montos.
                                       // Sin declararla aquí, el guardrail marca como inventada
                                       // justo la cifra que el prompt mandó poner y se paga una
                                       // segunda vuelta por un mensaje correcto — el mismo caso
                                       // que ya arreglaron el monto del acuerdo y el avance.
                                       montoPropuesto,
                                       // El monto del acuerdo previo. Lo dice la propia
                                       // acuerdoIncumplidoIA: sin el, el guardrail marca como
                                       // inventada la cifra que el prompt le ORDENO escribir, y
                                       // se paga una segunda vuelta por un mensaje correcto.
                                       _acuerdo && _acuerdo.monto,
                                       // Mismo motivo: obtenerBloqueAvanceIA le manda escribir
                                       // "ya cubrió N de los M pagos".
                                       c && c.pagosRealizados, c && c.numeroPagos,
                                       // LAS CIFRAS DE LA OFERTA DEL PAX. El prompt le ORDENA
                                       // citarlas tal cual; sin declararlas aqui el guardrail
                                       // las marca como inventadas y se paga una segunda
                                       // vuelta por un mensaje que estaba bien. Es el mismo
                                       // motivo por el que ya estan el acuerdo y el avance.
                                       _iaOferta)}, (bloqueCorreccion) =>
      segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:[{parts:[{text:(_srvUser||userPrompt)}]}],
                       genCfg:configGeneracionIA('cobranza', MODELOS_REDACCION[0]),
                       bloqueCorreccion}));
    texto = _rev.texto;
    const gr = _rev.gr;
    const dbgEl=document.getElementById('ia-debug-linea');
    // v379: además de la línea compacta se arma el bloque copiable. Se
    // guarda en window para que el botón lo lea sin recalcular nada: si
    // se rearmara al tocar el botón, el sorteo ya habría rotado y el
    // diagnóstico describiría un prompt distinto del que produjo ESTE
    // mensaje — que es justo el error que viene a cerrar.
    try{
      window._ultimoDiagIA = armarDiagnosticoIA({
        build: BUILD_IA, pantalla: 'ficha', via: viaServidor ? 'servidor' : 'teléfono',
        revision: MENSAJE_FINAL_SERVIDOR ? (_srvFinal ? 'servidor' : 'teléfono') : undefined,
        modelo: modeloUsado, seRepitio: _rev.seRepitio, mejoro: _rev.mejoro,
        etapa: _iaEtapa,     etapaEf:     _iaEtapa,
        objetivo: _iaObjetivo, objetivoEf: _arb.objetivoEf,
        tono: _iaTono,       tonoEf:      _arb.presionEf,
        extension: lineasCustom > 0 ? (lineasCustom + ' líneas') : _iaExtension,
        extensionEf: lineasCustom > 0 ? (lineasCustom + ' líneas') : _arb.extensionEf,
        checkboxMonto: _iaIncluirMonto, montoManual, dias: diasEfectivos,
        // "monto $0" era mentira: con saldo 0 el builder NO emite cifra
        // (comprobado armando el prompt). Decirlo mal manda a buscar un
        // fallo del motor cuando el dato a revisar es la ficha del cliente.
        montoAlModelo: !incluirMontoEfectivo ? 'SIN monto (checkbox apagado o situación sin cifra)'
                     : (montoPropuesto > 0 ? 'propuesta $' + montoPropuesto
                     : (saldoNum > 0 ? 'monto $' + saldoNum
                     : 'SIN monto: el saldo calculado da 0 — revisar la ficha del cliente')),
        prompt: (_srvSys || systemPrompt),
        palancas: construirSystemPromptV2IA.ultimasPalancas || [],
        guardrail: gr.resumen, texto,
      });
    }catch(err){ window._traza && window._traza('ia-mensajes/diagIA', err); }
    if(dbgEl) dbgEl.textContent = `${BUILD_IA} · ${viaServidor?'servidor':'teléfono'}${etiquetaRevisionIA(!!_srvFinal)} · ${String(modeloUsado||'?').replace('gemini-','').replace('-preview','')}${_rev.seRepitio?(_rev.mejoro?' · corregido':' · 2ª vuelta sin éxito'):''} · ${_iaEtapa}/${_arb.objetivoEf}${_arb.objetivoEf!==_iaObjetivo?'*':''}/${_arb.presionEf}${_arb.presionEf!==_iaTono?'*':''} · ext: ${lineasCustom>0?(lineasCustom+' lineas'):(_arb.extensionEf+(_arb.extensionEf!==_iaExtension?'*':''))}${esLargoFicha?' (largo)':''} · checkbox monto: ${_iaIncluirMonto?'✓':'✗'} · manual leído: ${montoManual>0?'$'+montoManual:'—'} · dias: ${diasEfectivos>0?diasEfectivos:'—'} · cifra: ${_iaCifra}${sugeridoManual>0?(' $'+sugeridoManual):''} · enviado al modelo: ${!incluirMontoEfectivo?'SIN monto':(montoPropuesto>0?('propuesta $'+montoPropuesto):('monto $'+saldoNum))} · ${gr.resumen}${_esRecado?(' · recado: '+(leerNotaRecadoIA(_refContexto).senales.join('+')||(_refContexto?'nota SIN señal reconocida':'sin nota'))):''}`;
    document.getElementById('ia-preview').value=texto;
    document.getElementById('ia-resultado').style.display='block';
    document.getElementById('ia-guardar-msg').textContent='';
  }catch(e){
    console.error(e);
    window._iaAvisar('❌ No se pudo generar el mensaje: '+e.message);
  }finally{
    btn.disabled=false; btn.textContent=txtOriginal;
  }
};

window.enviarMensajeIA=function(){
  const c=window.DB[window._wk]; if(!c) return;
  const texto=document.getElementById('ia-preview').value.trim();
  if(!texto){window._iaAvisar('No hay mensaje para enviar.');return;}

  // ── A QUIÉN LE LLEGA ESTO (v325) ────────────────────────────────
  // Hasta v324 esta función mandaba SIEMPRE al teléfono del cliente,
  // también cuando el mensaje era un recado. O sea: el texto que dice
  // "su número me aparece como referencia de la señora Fulana" le
  // llegaba a la propia señora Fulana.
  //
  // Y NO HAY RESPALDO AL TELÉFONO DEL DEUDOR. Si falta el número de la
  // referencia, esto se para y lo dice. Caer al del cliente sería
  // mandar un mensaje escrito para un tercero a la persona equivocada,
  // que es peor que no mandar nada — y encima parecería que funcionó.
  const esRecado = _iaEsRecado();
  const destino = esRecado ? _iaRefTel() : String(c.telefono||'');
  if(esRecado && destino.length<10){
    window._iaAvisar('Falta el teléfono de la referencia. Escríbelo arriba, en "¿Quién es?": este mensaje NO se manda al cliente.');
    return;
  }
  // String() antes de replace: el teléfono PUEDE faltar, y c.telefono.replace()
  // sobre undefined reventaba. En la pantalla nativa ese error no lo atrapa
  // nadie: "Enviar" no hacía nada y no había ningún aviso de por qué.
  window.abrirWhatsAppTexto(destino, texto);
  // La conversación se guarda con quien SE CONVERSA. Un recado guardado
  // en el expediente del deudor le enseñaría al siguiente mensaje del
  // titular frases escritas para un tercero, y dejaría al siguiente
  // recado creyendo que es el primero.
  agregarTurnoHistorialIA(
    esRecado ? 'tel:'+destino : claveHistorialIA(window._wk),
    'gestor', texto); // memoria de conversación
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
// index.html no importa del núcleo: el aviso de horario lo necesita ahí.
window.dentroDeHorarioIA = dentroDeHorarioIA;
// Directos las usa con clave por teléfono. Van por window y no por import
// porque el almacén vive junto al historial, que es de este archivo.
window._iaRefContexto = _iaRefContexto;
// La pantalla lo necesita para frenar el recado cuando la nota dice que
// esa persona pidió que no le escriban. La pregunta se exporta, no la
// lista de patrones: una segunda copia de la regla en index.html sería
// la que se queda atrás.
window.leerNotaRecadoIA = leerNotaRecadoIA;
window.leerPalancasGastadasIA = leerPalancasGastadasIA;
window.guardarPalancasGastadasIA = guardarPalancasGastadasIA;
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
  construirSystemPromptSmsIA,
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
// Marca de "el servidor se quedó sin tiempo". No es un Error porque no
// es el final del camino: es la señal de que toca reintentar más chico.
const _SIN_TIEMPO = Symbol('sin-tiempo');

/**
 * Una tanda de intentos contra los modelos, con la imagen ya lista.
 *
 * ── LOS CINCO FALLOS DABAN EL MISMO MENSAJE ────────────────────────
 * Antes, cinco causas distintas —servidor cortado, modelo inexistente,
 * respuesta truncada, imagen ilegible, JSON malformado— acababan todas
 * en "La respuesta no vino en JSON válido. Toma la foto más de frente".
 * Ese mensaje manda a repetir la foto, que es justo lo único que NO
 * arregla ninguna de las cinco. De ahí las tardes perdidas repitiendo
 * fotos.
 *
 * Ahora cada una se nombra, y todas quedan anotadas en la traza —
 * Ajustes → traza, sin cable ni consola, que es lo único que hay aquí.
 */
async function _pedirLecturaAlta(img, etiqueta){
  let data=null, lastErr=null, cortado=false;

  for(const modelo of MODELOS_EXTRACCION){
    try{
      const esGemini3=modelo.startsWith('gemini-3');
      // 1600, no 900. El JSON de salida tiene 23 campos con nombres
      // largos: entre las llaves, las comillas y un domicilio completo
      // se acerca a los 900 más de lo que parece, y pasarse NO da un
      // error — da un JSON cortado a media llave, que es indistinguible
      // de una foto mala. Los tokens de salida que no se usan no se
      // cobran; el margen es gratis.
      const genCfg = esGemini3
        ? {maxOutputTokens:1600,temperature:0.1,thinkingConfig:{thinkingLevel:'MINIMAL'}}
        : {maxOutputTokens:1600,temperature:0.1,thinkingConfig:{thinkingBudget:0}};
      const res=await fetchConTope(
        GEMINI_PROXY_URL,
        {method:'POST', headers:{'Content-Type':'application/json'},
         body:JSON.stringify({
           modelo,
           contents:[{parts:[{inline_data:{mime_type:img.mime, data:img.b64}}, {text:ALTA_SCAN_PROMPT}]}],
           generationConfig:genCfg
         })},
        // 45 s. Ya no hacen falta 60: la imagen va comprimida, así que
        // la subida son segundos y no medio minuto. Y del otro lado
        // manda el tope de Netlify (10 s), que es mucho más corto.
        45000
      );

      // ── res.ok NO SE MIRABA ──────────────────────────────────────
      // Un 502 de Netlify entraba directo a res.json(). Si el cuerpo
      // era texto ("Task timed out after 10.01 seconds") reventaba con
      // un SyntaxError; si era JSON de Lambda se aceptaba como
      // respuesta buena y moría más adelante buscando candidates.
      const crudo = await res.text();
      let json=null;
      try{ json = JSON.parse(crudo); }catch(e){ json = null; }

      if(!res.ok || !json){
        const pista = String(crudo||'').slice(0,160);
        window._traza && window._traza('ia-mensajes/escaneo:'+etiqueta,
          'HTTP '+res.status+' · '+modelo+' · '+img.kb+' KB · '+pista);
        // El corte de Netlify se reconoce por su huella: 502/504, o el
        // texto de Lambda. Es el único fallo que merece un reintento
        // más chico en vez de rendirse.
        if(res.status===504 || res.status===502 || /timed out|task timeout/i.test(crudo)){
          cortado = true; continue;
        }
        lastErr = (json && json.error) || {message:'El servidor respondió '+res.status+'. '+pista};
        continue;
      }
      if(json.error){
        window._traza && window._traza('ia-mensajes/escaneo:'+etiqueta,
          modelo+' · '+(json.error.code||'')+' '+(json.error.message||''));
        // El proxy marca su propio corte con 504 antes de que Lambda lo
        // mate, para que llegue un JSON legible en vez de una página.
        if(json.error.code===504){ cortado = true; continue; }
        lastErr=json.error; continue;
      }
      data=json; break;
    }catch(e){
      window._traza && window._traza('ia-mensajes/escaneo:'+etiqueta, e);
      lastErr={message:String((e&&e.message)||e)};
      continue;
    }
  }

  if(!data) return cortado ? _SIN_TIEMPO
    : (()=>{ throw new Error((lastErr&&lastErr.message)||'No se pudo leer la imagen (revisa tu conexión).'); })();

  const cand = data.candidates?.[0] || {};
  let texto=(cand.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();
  texto=texto.replace(/^```(?:json)?\s*|\s*```$/g,'').trim();

  // ── UN CORTE POR TOKENS SE DICE, NO SE DISFRAZA ────────────────────
  // Con MAX_TOKENS el texto llega partido a media llave y el JSON.parse
  // falla. Sin este aviso, el gestor leía "toma la foto más de frente"
  // por un fallo que no tiene absolutamente nada que ver con la foto.
  if(cand.finishReason==='MAX_TOKENS' && !texto.trim().endsWith('}')){
    window._traza && window._traza('ia-mensajes/escaneo:'+etiqueta, 'MAX_TOKENS · '+texto.length+' car.');
    throw new Error('La lectura se cortó a la mitad (el documento traía demasiados campos). Vuelve a intentar; si se repite, fotografía solo la parte con los datos del crédito.');
  }

  let ex=null;
  try{ ex=JSON.parse(texto); }catch(e){
    const m=texto.match(/\{[\s\S]*\}/);
    if(m){ try{ ex=JSON.parse(m[0]); }catch(err){ window._traza && window._traza("ia-mensajes/texto", err); } }
  }
  if(!ex){
    window._traza && window._traza('ia-mensajes/escaneo:'+etiqueta, 'sin JSON · finish='+(cand.finishReason||'?')+' · '+texto.slice(0,120));
    if(!texto) throw new Error('El modelo no devolvió nada'+(cand.finishReason?' ('+cand.finishReason+')':'')+'. Vuelve a intentar.');
    throw new Error('La respuesta no vino en JSON válido. Toma la foto más de frente y vuelve a intentar.');
  }
  return ex;
}

// ── DÓNDE SE QUEDÓ ────────────────────────────────────────────────────
// Depurar esto es depurar a ciegas: pasa dentro de un WebView tapado por
// una hoja nativa, sin cable y sin consola. Un fallo que solo dice
// "Tardó demasiado" no distingue entre no comprimió, no salió, no
// contestó y no se entendió — y cada uno se arregla en otro sitio.
//
// Este marcador se actualiza en cada paso y viaja DENTRO del mensaje de
// error. Cuesta una variable y ahorra un ciclo entero de ida y vuelta.
let _pasoEscaneo = '—';
function _paso(p){ _pasoEscaneo = p; window.__nuevoClienteScanPaso = p; }

async function _analizarImagenAlta(dataUrl){
  // ── PRIMERO SE ENCOGE, DESPUÉS SE MANDA ────────────────────────────
  // Antes esto recibía el base64 crudo de la cámara (3–8 MB) y lo
  // empujaba tal cual por la función de Netlify, que no admite más de
  // 6 MB. Ver ia-imagen.js para la historia completa.
  _paso('comprimiendo');
  let img = await prepararImagen(dataUrl, ESCANEO_NORMAL);
  _paso('enviando ' + img.kb + 'KB');
  let ex = await _pedirLecturaAlta(img, 'normal');

  // ── EL SEGUNDO INTENTO ES MÁS CHICO, NO EL MISMO ───────────────────
  // Repetir la misma petición contra un servidor que se quedó sin
  // tiempo da el mismo resultado y solo gasta otros diez segundos del
  // gestor. Menos píxeles son menos mosaicos que leer, así que el
  // segundo intento sí tiene motivo para terminar donde el primero no.
  //
  // Se lee peor: es una degradación a sabiendas. La tarjeta de revisión
  // sigue delante de cada campo, así que una lectura peor no se cuela
  // sin que Angel la vea — y una lectura peor gana a ninguna.
  if(ex === _SIN_TIEMPO){
    window._traza && window._traza('ia-mensajes/escaneo', 'servidor sin tiempo a '+img.kb+' KB; se reintenta degradado');
    _paso('comprimiendo (2)');
    img = await prepararImagen(dataUrl, ESCANEO_DEGRADADO);
    _paso('enviando ' + img.kb + 'KB (2)');
    ex = await _pedirLecturaAlta(img, 'degradado');
    if(ex === _SIN_TIEMPO){
      throw new Error('El servidor se quedó sin tiempo dos veces (corta a los 10 s). No es la foto: es la conexión o el servidor. Vuelve a intentar en un minuto.');
    }
  }
  _paso('normalizando');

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
    // dataURL completo, no el base64 pelado: _analizarImagenAlta ahora
    // comprime antes de mandar, y para eso necesita poder redibujar la
    // imagen. Este era el camino que reventaba siempre — mandaba el
    // archivo TAL COMO SALE DE LA CÁMARA (3–8 MB) contra un tope de 6.
    const dataUrl = await archivoADataUrl(file);
    const {lim, avisoCuadre} = await _analizarImagenAlta(dataUrl);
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
/**
 * Lo que Kotlin puede leer sin romperse.
 *
 * ── EL CANAL DE VUELTA MANGA LOS DATOS ──────────────────────────────
 * Kotlin recoge esto con evaluateJavascript y lo desescapa a mano:
 * `trim('"')` más un `replace("\\\"", "\"")`. Eso cubre las comillas y
 * NADA MÁS. Un mensaje de error con una comilla dentro —y los errores
 * de la API vienen en JSON, o sea llenos de comillas— sale del
 * desescapado como JSON malformado, el JSONObject truena, y ese fallo
 * cae en un `catch` que simplemente vuelve a sondear.
 *
 * Resultado: el error existía, tenía la respuesta dentro, y se perdía
 * en setenta segundos de silencio que acababan en "Tardó demasiado".
 * Lo metí yo al empezar a incluir el cuerpo de la respuesta en el
 * mensaje.
 *
 * Se sanea aquí, del lado de JS, y no en Kotlin: arreglarlo allá cuesta
 * una compilación a ciegas y ésta es la última pieza de la cadena que
 * todavía se puede tocar sin gastar una.
 */
function _paraKotlin(texto){
  return String(texto == null ? '' : texto)
    .replace(/[\\"'\u201C\u201D]/g, ' ')   // comillas y barras: lo que rompe el desescapado
    .replace(/\s+/g, ' ')                  // saltos de línea y tabs
    .trim()
    .slice(0, 220);
}

window.analizarEscaneoNativo = async function(dataUrl){
  window.__nuevoClienteScanRes = null;
  window.__nuevoClienteScanErr = null;
  _paso('recibiendo foto');
  try{
    // ── TOPE DURO, PASE LO QUE PASE ──────────────────────────────────
    // El sondeo de Kotlin se rinde a los 70 s. Si esta función no ha
    // terminado para entonces —una promesa que no resuelve, un fetch
    // que ni falla ni contesta— el gestor ve "Tardó demasiado", que no
    // dice nada, en vez del paso donde se quedó, que lo dice todo.
    //
    // 40 s deja margen de sobra para dos intentos y sigue estando muy
    // por debajo de los 70 del sondeo.
    const {lim, avisoCuadre} = await Promise.race([
      // Ya llega reducida a 1600px por leerComoDataUrl() en
      // NuevoClienteSheet.kt, pero pasa igual por la compresión: 1600 a
      // calidad 80 siguen siendo cientos de KB y unos segundos de más
      // dentro de los diez que da Netlify.
      _analizarImagenAlta(dataUrl),
      new Promise((_, rej) => setTimeout(
        () => rej(new Error('Se quedó en: ' + _pasoEscaneo + ' (40 s sin terminar)')), 40000)),
    ]);
    // ── EL RESULTADO VUELVE POR EL MISMO CANAL FRÁGIL ────────────────
    // Los valores leídos van a campos reales, así que aquí NO se
    // recorta ni se cambia el contenido: solo se quitan los tres
    // caracteres que rompen el desescapado de Kotlin (comilla doble,
    // comilla simple, barra invertida) y se sustituyen los saltos de
    // línea por " · ".
    //
    // Ese salto de línea no es hipotético: `notas` SIEMPRE lo lleva
    // cuando se lee del Sistema Regional. Y como Kotlin solo desescapa
    // las comillas, hasta ahora llegaba al campo como un "\n" literal
    // impreso dentro de las notas del cliente.
    const limpiar = v => (v == null) ? null : String(v)
      .replace(/[\r\n]+/g, ' · ')
      .replace(/[\\"'\u201C\u201D]/g, '')
      .trim();
    const limSeguro = {};
    for(const k in lim) limSeguro[k] = limpiar(lim[k]);

    // Se guarda como OBJETO directo, no pre-convertido a JSON.stringify:
    // así el único stringify que ocurre es el del propio sondeo de
    // Kotlin (que envuelve TODO en un solo JSON.stringify), evitando un
    // doble escapado que solo complicaría el parseo sin ningún
    // beneficio real.
    window.__nuevoClienteScanRes = {lim: limSeguro, avisoCuadre: _paraKotlin(avisoCuadre)};
    _paso('listo');
  }catch(e){
    // El paso viaja DENTRO del mensaje: es lo que convierte "no
    // funciona" en algo accionable sin otro ciclo de ida y vuelta.
    const msg = String((e && e.message) || e || 'error');
    window._traza && window._traza('ia-mensajes/escaneoNativo', '[' + _pasoEscaneo + '] ' + msg);
    window.__nuevoClienteScanErr = _paraKotlin('[' + _pasoEscaneo + '] ' + msg);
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
  try{ if(window.actualizarCamposPago) window.actualizarCamposPago('f'); }catch(err){ window._traza && window._traza("ia-mensajes/aplicarAltaScan", err); }
  try{ if(window.actualizarResumenNuevo) window.actualizarResumenNuevo(); }catch(err){ window._traza && window._traza("ia-mensajes/aplicarAltaScan", err); }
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
