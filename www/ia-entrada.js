// ═══════════════════════════════════════════════════════════════
// ia-entrada.js — LA ENTRADA DE LOS MENSAJES, SIN NAVEGADOR (v418)
// ═══════════════════════════════════════════════════════════════
//
// QUÉ ES
// Lo que cada generador del teléfono calculaba ANTES de armar el
// prompt: la situación arbitrada, las cifras que valen, el perfil de
// pago, el acuerdo incumplido y los cuatro bloques de memoria. Hasta la
// v417 eso vivía mezclado con el DOM y con localStorage dentro de
// ia-mensajes.js, así que el servidor solo podía recibirlo YA RESUELTO:
// el teléfono calculaba y armar-prompt obedecía. Kotlin no podía ocupar
// el lugar del teléfono sin reescribir todo esto.
//
// Ahora es un módulo PURO: sin DOM, sin window, sin localStorage. Todo
// lo que lee entra como parámetro (el cliente, lo elegido en la hoja,
// lo del gestor, el reloj y un lector de memoria). Lo usan los dos
// lados con el MISMO código:
//   · el teléfono (ia-mensajes.js, ia-negociacion.js, ia-directos.js),
//     que le pasa sus lecturas de siempre y manda lo de siempre;
//   · armar-prompt.mjs en el modo `crudo`, que recibe los datos tal
//     cual (el cliente de Firebase, la hoja, la memoria guardada) y arma
//     él mismo `opciones` y `memoria`.
//
// ESTA PIEZA MUEVE DÓNDE SE CALCULA, NO QUÉ SE CALCULA. Cada línea de
// aquí salió del generador del teléfono con el mismo orden y la misma
// expresión; herramientas/entrada-cruda.mjs corre el ia-mensajes.js real
// contra esto sobre miles de clientes y exige 0 diferencias, y
// herramientas/neg-libre-servidor.mjs hace lo mismo con la negociación
// v1 y el número libre.
//
// LO QUE SIGUE EN EL TELÉFONO: todo lo que escribe (Firebase, memoria,
// palancas gastadas), la red, el guardrail de respaldo y las pantallas.
// Lo que lee de fuera le llega aquí como función: `perfil` y `acuerdo`
// (en el teléfono, las de index.html y compromisos.js; en el servidor,
// las copias de abajo) y `leer` (la memoria).
//
// DOS COPIAS VIGILADAS: calidadPagoIA es la calidadPago de index.html y
// acuerdoIncumplidoIA la de compromisos.js. El teléfono sigue usando
// las suyas; el servidor necesita éstas porque recibe el cliente crudo.
// Si cambias aquellas, cambia éstas: entrada-cruda.mjs corre las dos
// sobre los mismos datos y en tres zonas horarias, y dice cuál difiere.
// ═══════════════════════════════════════════════════════════════

import {
  resolverSituacionV2, PRESIONES_V2, OBJETIVOS_V2, SOLUCIONES_IA, EXTENSIONES_IA, extensionDeV2,
  calcularSaldoConvenioIA, cifraPermitidaIA, propuestaPermitidaIA,
  obtenerConsecuenciasIA, SIN_CONSECUENCIAS_V2, obtenerBloqueAvanceIA,
  construirBloqueAcuerdoIA, construirBloqueDatosIA, construirBloqueDatosRecadoIA,
  construirSystemPromptV2IA, construirBloqueContextoIA,
  estiloAleatorioIA, APERTURAS_ESTILO_NEG, CIERRES_ESTILO_NEG, ZONA_GESTOR,
  // v419: la respuesta legal de la hoja y las dos preguntas del recado
  // que la hoja hacía antes de generar (ver precondicionCrudoIA).
  TONOS_IA, revisarNombreRefIA, leerNotaRecadoIA,
} from './ia-nucleo.js';
import {
  EXTENSIONES_NEGOCIACION_IA, obtenerSemillaVariabilidadNegociacionIA,
  obtenerEjemploFewShotNegociacionIA, obtenerArgumentosNegociacionIA,
  construirBloqueAlternativasNegociacionIA, construirBloqueExcusaNegociacionIA,
  obtenerBloquePerfilNegociacionIA, obtenerBloqueAvanceNegociacionIA,
  ESQUELETOS_NEG_IA, CONTRAEJEMPLO_NEG_IA, construirBloqueDatosNegociacionIA,
} from './ia-nucleo-neg.js';

// ══════════════════════════════════════════════════════════════════
// EL RELOJ
// ══════════════════════════════════════════════════════════════════
// Cinco cosas de la entrada dependen de la fecha: el perfil de pago
// (pagoIdx y los huecos del historial), el acuerdo de los últimos 30
// días, el día del pago guardado y la caducidad del historial. En el
// teléfono todas usan la hora LOCAL (`new Date(a, m, d)`, getDay()…).
// En Netlify la hora local es UTC, seis horas adelante: el mismo código
// daba otro día cerca de la medianoche. Es el fallo que ia-nucleo.js ya
// cerró para el bloque [HOY] fijando la zona (ZONA_GESTOR).
//
// Aquí el reloj entra como parámetro, con cuatro preguntas:
//   ahora              ms de "ahora" (el del teléfono, que viaja)
//   fecha(x)           lo que da `new Date(x).getTime()` en el teléfono
//   medianoche(a,m,d)  lo que da `new Date(a, m, d).getTime()`
//   partes(ms)         {y, m, d, dow} como getFullYear/getMonth/…
// relojLocalIA las contesta con el Date del propio proceso (el
// teléfono: es literalmente lo de antes). relojEnZonaIA las contesta en
// la zona que diga el teléfono, corra donde corra (el servidor).

/** El reloj del propio proceso: el teléfono. Idéntico a lo de antes. */
export function relojLocalIA(ahora) {
  const t = (ahora == null) ? Date.now() : Number(ahora);
  return {
    ahora: t,
    fecha: x => new Date(x).getTime(),
    medianoche: (a, m, d) => new Date(a, m, d).getTime(),
    partes: ms => {
      const d = new Date(ms);
      return { y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), dow: d.getDay() };
    },
  };
}

const _FORMATEADORES = new Map();
function _formateador(zona) {
  let f = _FORMATEADORES.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zona, hourCycle: 'h23', era: 'short',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    _FORMATEADORES.set(zona, f);
  }
  return f;
}

/** La hora de pared (como si fuera UTC) de un instante, en la zona. */
function _paredEnZona(zona, ms) {
  const p = {};
  for (const x of _formateador(zona).formatToParts(new Date(ms))) p[x.type] = x.value;
  let y = Number(p.year);
  if (/^B/.test(String(p.era || ''))) y = 1 - y;   // antes de Cristo: el año 0 de JS es 1 a. C.
  // setUTCFullYear y no Date.UTC: Date.UTC convierte los años 0–99 en
  // 1900–1999, y aquí el año ya es el de verdad.
  const d = new Date(0);
  d.setUTCFullYear(y, Number(p.month) - 1, Number(p.day));
  d.setUTCHours(Number(p.hour) % 24, Number(p.minute), Number(p.second), 0);
  return d.getTime();
}

/** Cuánto hay que sumar a UTC para tener la hora de la zona, en ms. */
function _desfase(zona, ms) {
  const seg = ms - (((ms % 1000) + 1000) % 1000);
  return _paredEnZona(zona, seg) - seg;
}

/**
 * De hora de pared (codificada como si fuera UTC) a instante, como hace
 * V8 con la hora local: en el traslape de un cambio de horario gana el
 * instante más temprano; en el hueco, el desfase de antes del cambio.
 */
function _paredAInstante(zona, pared) {
  if (!isFinite(pared)) return NaN;
  const antes = _desfase(zona, pared - 864e5), despues = _desfase(zona, pared + 864e5);
  const validos = [...new Set([pared - antes, pared - despues])]
    .filter(t => _desfase(zona, t) === pared - t)
    .sort((a, b) => a - b);
  return validos.length ? validos[0] : pared - antes;
}

// ¿V8 lee este texto como hora ABSOLUTA (UTC o con desfase escrito) o
// como hora LOCAL? La fecha sola ISO ("2026-01-05", que es lo que guarda
// el <input type="date">) es UTC; con hora y sin zona, local; las formas
// viejas ("2026-1-5", "1/5/2026", con espacios) son locales salvo que
// traigan zona. Medido contra V8 en tres zonas en entrada-cruda.mjs.
const _ISO_SOLO_FECHA = /^(?:[+-]\d{6}|\d{4})(?:-\d{2}(?:-\d{2})?)?$/;
const _CON_ZONA = /(?:\d(?:Z|z)$|[+-]\d{2}:?\d{2}\s*$|\b(?:GMT|UTC|UT|EST|EDT|CST|CDT|MST|MDT|PST|PDT)\b|\d\s*Z\b)/;

function _fechaEnZona(zona, x) {
  if (x !== null && typeof x === 'object') {
    const p = x.valueOf();
    x = (p !== null && typeof p === 'object') ? String(x) : p;
  }
  if (typeof x !== 'string') return new Date(x).getTime();   // número, null, undefined: no dependen de la zona
  const t = new Date(x).getTime();
  if (isNaN(t)) return NaN;
  if (_ISO_SOLO_FECHA.test(x) || _CON_ZONA.test(x)) return t;
  // Local: lo escrito es la hora de pared. Se lee en la zona del
  // proceso (en Netlify, UTC) y se vuelve a poner en la del teléfono.
  const d = new Date(t);
  const pared = new Date(0);
  pared.setUTCFullYear(d.getFullYear(), d.getMonth(), d.getDate());
  pared.setUTCHours(d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  return _paredAInstante(zona, pared.getTime());
}

/** ¿La zona existe para este motor? Una zona rara no puede tumbar el mensaje. */
function _zonaValida(zona) {
  try { _formateador(String(zona)); return true; } catch (e) { return false; }
}

/**
 * El reloj del teléfono, calculado en otra máquina: la zona que manda el
 * teléfono (o ZONA_GESTOR si no la manda o no se reconoce) y su "ahora".
 */
export function relojEnZonaIA(ahora, zona) {
  const z = (zona && _zonaValida(zona)) ? String(zona) : ZONA_GESTOR;
  const t = (ahora == null || !isFinite(Number(ahora))) ? Date.now() : Number(ahora);
  return {
    ahora: t,
    zona: z,
    fecha: x => _fechaEnZona(z, x),
    // Date.UTC hace lo mismo que el constructor local con los años
    // 0–99 y con los meses o días fuera de rango (los desborda).
    medianoche: (a, m, d) => _paredAInstante(z, Date.UTC(a, m, d)),
    partes: ms => {
      if (!isFinite(ms)) return { y: NaN, m: NaN, d: NaN, dow: NaN };
      const p = new Date(_paredEnZona(z, ms) + (((ms % 1000) + 1000) % 1000));
      return { y: p.getUTCFullYear(), m: p.getUTCMonth(), d: p.getUTCDate(), dow: p.getUTCDay() };
    },
  };
}

/** AAAA-MM-DD de hoy, armado a mano (ver _iaHoyISO en la v417). */
export function hoyISOIA(reloj) {
  const d = reloj.partes(reloj.ahora);
  const p = n => String(n).padStart(2, '0');
  return `${d.y}-${p(d.m + 1)}-${p(d.d)}`;
}

// ══════════════════════════════════════════════════════════════════
// LOS CAMPOS NUMÉRICOS
// ══════════════════════════════════════════════════════════════════
/**
 * campoNum de ia-campos.js, sobre el TEXTO del campo: quita todo lo que
 * no sea dígito ("1,500", "$800") y da 0 si no hay un número positivo.
 */
export function numeroDeCampoIA(texto) {
  const n = parseInt(String(texto == null ? '' : texto).replace(/[^\d]/g, ''), 10);
  return (isFinite(n) && n > 0) ? n : 0;
}

// ══════════════════════════════════════════════════════════════════
// LA MEMORIA: LAS CLAVES Y LOS BLOQUES
// ══════════════════════════════════════════════════════════════════
// Cinco familias de claves, las mismas que tenía localStorage (ver
// ia-memoria.js, que es quien las guarda). Aquí solo se leen: cada
// función recibe el TEXTO guardado —o null— y devuelve lo que el
// generador usaba. El lector (`leer`) lo pone quien llama.

export const PREFIJOS_MEMORIA_IA = ['iaPrevMsg:', 'iaVar:', 'iaHistorial:', 'iaContacto:', 'iaPalancas:'];

export const claveMemoriaIA = {
  previo: (clave, etapa) => `iaPrevMsg:${clave}:${etapa}`,
  variedad: tool => 'iaVar:' + tool,
  historial: clave => `iaHistorial:${clave}`,
  palancas: clave => 'iaPalancas:' + clave,
  contacto: clave => 'iaContacto:' + clave,
};

// PLAZO: 30 días (ver HISTORIAL_IA_MAX_DIAS en ia-mensajes.js, que lo
// reexporta: la negociación y Directos lo pintan en pantalla).
export const HISTORIAL_IA_MAX_DIAS = 30;

/**
 * La llave de la conversación: el teléfono del cliente si tiene 10
 * dígitos, si no su clave de Firebase. Era claveHistorialIA, que leía
 * window.DB; aquí el cliente entra como parámetro.
 */
export function claveHistorialDeIA(cliente, clienteKey) {
  const tel = (cliente && cliente.telefono) ? String(cliente.telefono).replace(/\D/g, '').slice(-10) : '';
  if (tel.length === 10) return 'tel:' + tel;
  return clienteKey || '';
}

/** {a, c} de la memoria de variedad; vacía si no hay o no se entiende. */
// v530 · Con `a` o `c` ausentes (la memoria con solo `es` o `pm`) cada mensaje tronaba con 400 al armarse.
export function variedadDesdeIA(guardado) {
  let v = null;
  try { v = JSON.parse(guardado); } catch (e) { v = null; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { a: [], c: [] };
  return { ...v, a: Array.isArray(v.a) ? v.a : [], c: Array.isArray(v.c) ? v.c : [] };
}

// ── LA MEMORIA ENTRE CLIENTES (ver la historia larga en ia-mensajes.js,
// junto a variedadRegistrarIA) ──────────────────────────────────────
// La ventana, la normalización y el corte en frases viven aquí porque
// también los necesita quien escriba la memoria sin WebView.
export const VAR_VENTANA_IA = 3;
// v421 · «SEÑORA» TAMBIÉN. Hasta la v420 el trato solo se normalizaba con
// «señor» y «señorita»: con «señora» —la regex exigía espacio tras
// «señor»— el nombre real de la clienta se guardaba y salía en
// [FÓRMULAS QUEMADAS] de los mensajes a OTROS clientes. Lo usan el
// teléfono y el servidor (la memoria de la hoja de Kotlin), así que se
// corrige en los dos a la vez. Lo vigila memoria-entre-clientes.mjs.
export function variedadNormalizarIA(t) {
  return String(t)
    .replace(/\([^)]*\d[^)]*\)/g, '(cuenta)')             // (01-01-07604-44859523)
    .replace(/\$\s?[\d.,]+/g, '$monto')                    // $456 · $1,250
    .replace(/\b(señor|señora|señorita)\s+[^\s,.;:]+(\s+[^\s,.;:]+)?/gi, '$1 NOMBRE')
    .replace(/\s+/g, ' ').trim();
}
/**
 * La memoria de variedad después de registrar `texto`, o null si el
 * texto no deja nada que guardar (entonces no se escribe). `v` es lo que
 * devuelve variedadDesdeIA; se modifica y se devuelve.
 */
export function variedadConTextoIA(v, texto) {
  // Frases, no líneas: el mensaje es un párrafo corrido.
  const frases = String(texto)
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?¿?])\s+/)
    .map(x => x.trim())
    .filter(x => x.length > 12);
  if (!frases.length) return null;
  const esFirma = L => /^[\d\s\-+()·|]+$/.test(L)
                    || /^(Controla Mx|Gestor asignado)/i.test(L);
  // La cortesía de cierre es obligatoria desde la v357: prohibirla sería
  // prohibir lo que otra regla manda. Lo que interesa es la PETICIÓN.
  const esCortesia = L => /^(quedo|estoy|me pongo|quedamos)\s+(a sus [oó]rdenes|atento|pendiente)/i.test(L)
                       || /^(gracias|muchas gracias)\b/i.test(L);
  const utiles = frases.filter(x => !esFirma(x) && !esCortesia(x));
  if (!utiles.length) return null;
  // La apertura son los primeros CARACTERES, no la primera frase: así lo
  // guardado es siempre el molde y nunca el saludo a secas.
  const primera = variedadNormalizarIA(utiles.join(' ')).slice(0, 110);
  const ultima = variedadNormalizarIA(utiles[utiles.length - 1]).slice(0, 110);
  v.a = [primera, ...v.a.filter(x => x !== primera)].slice(0, VAR_VENTANA_IA);
  if (ultima && ultima !== primera) v.c = [ultima, ...v.c.filter(x => x !== ultima)].slice(0, VAR_VENTANA_IA);
  return v;
}

/** [FÓRMULAS QUEMADAS] a partir de la memoria de variedad ya leída. */
export function bloqueVariedadDesdeIA(v) {
  if (!v.a.length && !v.c.length) return '';
  const A = v.a.length ? ('Aperturas recientes — tu PRIMERA línea debe sonar distinta a TODAS estas:\n' + v.a.map(x => '· "' + x + '"').join('\n')) : '';
  const C = v.c.length ? ('Cierres recientes — tu petición final debe formularse distinto a TODOS estos:\n' + v.c.map(x => '· "' + x + '"').join('\n')) : '';
  return '[FÓRMULAS QUEMADAS] Así abrieron y cerraron los últimos mensajes a OTROS clientes. Lo que está prohibido es repetir la FÓRMULA — el giro, el orden de las palabras, la manera de pedir —, no las partes obligatorias: el saludo, la identificación y la cortesía van igual siempre y no cuentan como repetición. NOMBRE, (cuenta) y $monto son huecos, no texto.\n' + [A, C].filter(Boolean).join('\n');
}

/** [NO REPETIR] con el último mensaje de esta situación a este cliente. */
export function bloqueNoRepetirDesdeIA(previo) {
  if (!previo) return '';
  return `[NO REPETIR] Este cliente ya recibió antes el siguiente mensaje en esta misma situación. Tu nuevo mensaje tiene que apoyarse en otro argumento y no reciclar sus frases. Cambia también por dónde empiezas, salvo que el formato del mensaje te obligue a un arranque fijo:\n"${previo}"`;
}

/** Los turnos guardados, tal cual (vacío si no hay o no se entiende). */
export function turnosDesdeIA(guardado) {
  try { return guardado ? JSON.parse(guardado) : []; } catch (e) { return []; }
}
/** Los turnos que no han caducado (30 días contra `ahora`). */
export function turnosVigentesIA(turnos, ahora) {
  const limite = ahora - HISTORIAL_IA_MAX_DIAS * 24 * 60 * 60 * 1000;
  return turnos.filter(t => t && t.fecha && t.fecha >= limite);
}

/** [HISTORIAL DE LA CONVERSACIÓN] — la negociación v1 y la directa. */
export function bloqueHistorialDesdeIA(turnos) {
  if (!turnos.length) return '';
  const lineas = turnos.map(t => `${t.quien === 'cliente' ? 'Cliente' : 'Gestor'}: ${t.texto}`).join('\n');
  return `[HISTORIAL DE LA CONVERSACIÓN — últimos ${HISTORIAL_IA_MAX_DIAS} días, más antiguo primero] Esto ya se dijo antes de este mensaje nuevo. Mantén coherencia con esto: no repitas una oferta ya hecha como si fuera nueva, no ignores lo que el cliente ya aclaró, no contradigas lo que ya se le dijo.\n${lineas}`;
}

/**
 * Cuántos mensajes seguidos le ha mandado el gestor desde la última vez que
 * el cliente contestó (v423: el prompt del gestor lo lee como «no contesta»
 * desde 2). Solo con los turnos vigentes.
 */
export function sinRespuestaDesdeIA(turnos) {
  let n = 0;
  for (let i = turnos.length - 1; i >= 0; i--) {
    const t = turnos[i];
    if (!t) continue;
    if (t.quien === 'cliente') break;
    if (t.quien === 'gestor') n++;
  }
  return n;
}

/** [MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ] — lo que el gestor le mandó. */
export function bloqueMisMensajesDesdeIA(turnos) {
  const mios = turnos.filter(t => t && t.quien === 'gestor');
  if (!mios.length) return '';
  const lista = mios.slice(-4).map(t => '· "' + String(t.texto).slice(0, 220) + '"').join('\n');
  // "ni su estructura" se retiró: este bloque lo recibe también la
  // notificación formal, cuya estructura es obligatoria.
  return `[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ — NO SUENES IGUAL] Tu mensaje nuevo tiene que apoyarse en otro argumento y no reciclar sus frases. Cambia también por dónde empiezas, salvo que el formato del mensaje te obligue a un arranque fijo:\n${lista}`;
}

// Las palancas de los DOS últimos mensajes (ver _PAL_MAX en ia-mensajes.js).
export const PALANCAS_VUELTAS_IA = 2;
/** Las palancas gastadas, planas; vacío si no hay o no se entiende. */
export function palancasDesdeIA(guardado) {
  try {
    const a = guardado ? JSON.parse(guardado) : [];
    return Array.isArray(a) ? a.flat().filter(x => typeof x === 'string') : [];
  } catch (err) { return []; }
}
/** Las vueltas guardadas más la nueva, recortadas; lanza si lo guardado no se entiende. */
export function palancasConVueltaIA(guardado, usadas) {
  const prev = guardado ? JSON.parse(guardado) : [];
  return (Array.isArray(prev) ? prev : []).concat([usadas]).slice(-PALANCAS_VUELTAS_IA);
}

/**
 * Un lector que además APUNTA lo que leyó. Lo leído es exactamente lo
 * que el modo crudo tiene que mandar al servidor: ni una clave de más
 * (el historial entero pesaría megas) ni una de menos.
 */
export function lectorQueAnotaIA(leer) {
  const leidas = {};
  const f = k => {
    const v = leer(k);
    leidas[k] = (v === undefined) ? null : v;
    return v;
  };
  f.leidas = leidas;
  return f;
}

// ══════════════════════════════════════════════════════════════════
// LAS DOS COPIAS VIGILADAS (el servidor no tiene index.html ni compromisos.js)
// ══════════════════════════════════════════════════════════════════

// ── calidadPago de index.html (HELPERS · CALIDAD DE PAGO) ────────────
// Misma lógica, con el reloj como parámetro. El teléfono sigue usando la
// suya; entrada-cruda.mjs corre las dos sobre los mismos clientes.
const CALIDAD_UMBRAL_IA = { atrasoBatallozo: 2, huecosBatallozo: 3, huecosBuena: 1, diasHueco: 11 };
function _pagoIdxIA(c, reloj) {
  const ini = reloj.fecha(c.fechaInicio), hoy = reloj.ahora;
  return Math.min(Math.floor((hoy - ini) / (7 * 864e5)) + 1, c.numeroPagos);
}
// v421: sin los huecos, igual que getHist en index.html. Antes un historial
// con un pago borrado a la mitad reventaba en `x.fecha`: el teléfono se
// quedaba sin mensaje y el modo crudo del servidor contestaba 500.
function _getHistIA(c) { return (Array.isArray(c.historialPagos) ? [...c.historialPagos] : Object.values(c.historialPagos || {})).filter(x => x != null); }
function _parseFechaDMYIA(s, reloj) {
  const m = String(s || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return null;
  let y = +m[3]; if (y < 100) y += 2000;
  const dt = reloj.medianoche(y, +m[2] - 1, +m[1]);
  return isNaN(dt) ? null : dt;
}
function _calidadPagoAutoIA(c, reloj) {
  if (!c || c.tipo === 'ruta') return null;
  const atraso = Math.max(0, _pagoIdxIA(c, reloj) - (c.pagosRealizados || 0));
  // Números y no Date: se filtran los null, no los falsos (un 0 es una fecha).
  const fechas = _getHistIA(c).map(x => _parseFechaDMYIA(x.fecha, reloj)).filter(x => x !== null).sort((a, b) => a - b);
  let huecos = 0;
  for (let i = 1; i < fechas.length; i++) {
    if ((fechas[i] - fechas[i - 1]) / 864e5 > CALIDAD_UMBRAL_IA.diasHueco) huecos++;
  }
  if (atraso >= CALIDAD_UMBRAL_IA.atrasoBatallozo || huecos >= CALIDAD_UMBRAL_IA.huecosBatallozo) return 'batallozo';
  if (atraso <= 0 && huecos <= CALIDAD_UMBRAL_IA.huecosBuena) return 'buena';
  return 'regular';
}
/** El perfil de pago: la marca manual si la hay, si no el cálculo. null en ruta. */
export function calidadPagoIA(c, reloj) {
  if (!c || c.tipo === 'ruta') return null;
  return c.calidadPagoManual || _calidadPagoAutoIA(c, reloj);
}

// ── acuerdoIncumplidoIA de compromisos.js ────────────────────────────
// Recibe los compromisos crudos ({clave: compromiso}, los de este
// cliente o todos) en vez de leer window._COMPROMISOS.
const _dineroIA = (n) => (n == null || !isFinite(n)) ? '' : '$' + Number(n).toLocaleString('es-MX');
export function acuerdoIncumplidoIA(compromisos, clienteKey, reloj) {
  if (!clienteKey) return null;
  const t = (compromisos && typeof compromisos === 'object') ? compromisos : {};
  const lista = Object.keys(t)
    .filter(k => t[k] && t[k].clienteKey === clienteKey && t[k].tipo === 'pago' && t[k].estado === 'incumplido')
    .map(k => ({ key: k, ...t[k] }))
    .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  if (!lista.length) return null;

  const cmp = lista[0];
  const [a, m, d] = String(cmp.fecha || '').split('-').map(Number);
  if (!a || !m || !d) return null;
  const cuando = reloj.medianoche(a, m - 1, d);
  const dias = Math.floor((reloj.ahora - cuando) / 864e5);
  if (dias < 0 || dias > 30) return null;

  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  return {
    fechaTxt: `${DIAS[reloj.partes(cuando).dow]} ${d} de ${MESES[m - 1]}`,
    montoTxt: cmp.monto ? _dineroIA(cmp.monto) : '',
    monto: cmp.monto || null,
  };
}

// ── Las dos cifras que se quedan en el cliente (v359) ────────────────
/**
 * Lo que guardarPagosDelClienteIA escribe en el cliente, o null si no
 * hay nada (sin cifras, o las mismas de hoy: generar cuatro veces no
 * cuesta cuatro escrituras).
 */
export function pagosAGuardarIA(c, requerido, sugerido, hoy) {
  const req = Math.round(Number(requerido) || 0);
  const sug = Math.round(Number(sugerido) || 0);
  if (req <= 0 && sug <= 0) return null;
  if (Math.round(Number(c.pagoRequerido) || 0) === req &&
      Math.round(Number(c.pagoSugerido) || 0) === sug &&
      String(c.pagoFecha || '') === hoy) return null;
  return { pagoRequerido: req, pagoSugerido: sug, pagoFecha: hoy };
}

// ══════════════════════════════════════════════════════════════════
// LA FICHA DEL CLIENTE — el generador de cobranza (cliente:cobrar)
// ══════════════════════════════════════════════════════════════════
/**
 * La entrada del mensaje de cobranza: lo que hasta la v417 calculaba
 * generarMensajeIA antes de armar el prompt, en el mismo orden.
 *
 * @param {object} p
 *   cliente   el cliente (se le aplican las cifras guardadas, como antes)
 *   clave     su clave de Firebase (window._wk)
 *   hoja      lo elegido: etapa, objetivo, tono, solucion, extension,
 *             monto (casilla), relacion, cifra, contexto, oferta y el
 *             TEXTO de los campos telContacto, lineas, montoManual,
 *             atraso, pagoSugerido, refTel, refNombre, refContexto
 *   gestor    { nombre, telControlaMx, telGestor } tal como se guardaron
 *   reloj     relojLocalIA / relojEnZonaIA
 *   leer      clave de memoria → texto guardado o null
 *   perfil    c → calidad de pago     (teléfono: window.calidadPago)
 *   acuerdo   () → acuerdo o null     (teléfono: window.acuerdoIncumplidoIA)
 *   alGuardarPagos  datos → escribirlos (solo el teléfono; opcional)
 * @returns {{cuerpo: {cliente, opciones, memoria}, calc: object}}
 *   `cuerpo` es lo que el teléfono le manda a armar-prompt; `calc`, lo
 *   que el generador sigue usando para su respaldo y su revisión.
 */
export function entradaCobranzaIA(p) {
  const c = p.cliente;
  const clave = p.clave;
  const h = p.hoja || {};
  const g = p.gestor || {};
  const reloj = p.reloj;
  const leer = p.leer;
  const telefono=String(h.telContacto == null ? '' : h.telContacto).trim();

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
    etapa:h.etapa, objetivo:h.objetivo, presion:h.tono, extension:h.extension
  });
  const sit = _arb.sit;
  const pres = PRESIONES_V2.find(x=>x.v===_arb.presionEf) || PRESIONES_V2[1];
  const obj = OBJETIVOS_V2.find(x=>x.v===_arb.objetivoEf) || OBJETIVOS_V2[0];

  const etapaObj=_arb.etapaObj;
  const tonoObj={v:'presion-'+pres.v, l:pres.l, instr:pres.tono};
  const solucionObj=SOLUCIONES_IA.find(s=>s.v===h.solucion) || SOLUCIONES_IA[0];

  const lineasCustom=numeroDeCampoIA(h.lineas);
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
  const montoManual=numeroDeCampoIA(h.montoManual);
  const atrasoManual=numeroDeCampoIA(h.atraso);
  const sugeridoManual=numeroDeCampoIA(h.pagoSugerido);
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
  const montoPropuesto = (h.cifra==='sugerido' && sugeridoManual>0 && propuestaPermitidaIA(h.etapa)) ? sugeridoManual : 0;
  // Se guarda lo CAPTURADO, no lo que acabó viajando: el requerido sigue
  // siendo el requerido aunque hoy se haya mandado la propuesta. Y AQUÍ,
  // antes de seguir: el cliente que viaja ya lleva las cifras de hoy
  // (optimista: la ficha ya lo enseña). Quien escribe a Firebase es el
  // teléfono (alGuardarPagos); el servidor solo lo ve en su copia.
  if(clave && c){
    const datos = pagosAGuardarIA(c, montoManual, sugeridoManual, hoyISOIA(reloj));
    if(datos){
      Object.assign(c, datos);
      if(p.alGuardarPagos) p.alGuardarPagos(datos);
    }
  }
  // Flag EFECTIVO: checkbox encendido Y monto real que mostrar. Ruta sin manual → nunca hay monto.
  // El respaldo del teléfono usa el MISMO árbitro que el servidor. Si
  // decidiera por su cuenta, un fallo de red devolvería la cifra sin que
  // nadie lo notara — que es como los mensajes viejos volverían a salir.
  const incluirMontoEfectivo = h.monto && cifraPermitidaIA(h.etapa); // gobierna TODAS las cifras; con saldo 0 el builder simplemente no emite monto
  // Días de atraso: solo del campo manual (lo que trae el PAX), y nunca
  // en 'seguimiento' (esa etapa no afirma el impago). Hasta v388 este
  // campo se llamaba "semanas" y se convertía ×7 más abajo; ya viene en
  // DÍAS, igual que el de Directos (ia-directos.js) y el del panel de
  // envío — los tres leen la misma pantalla del PAX. Ver el comentario
  // largo en armar-prompt.mjs.
  const diasEfectivos = (h.etapa!=='seguimiento' && !_arb.sit.sinDias && atrasoManual>0) ? atrasoManual : 0;
  // Tal como están guardados en el teléfono (localStorage), sin recortar.
  const nombreGestor=String(g.nombre||'').trim();
  const telControlaMx=String(g.telControlaMx||'').trim();
  const telGestorFirma=String(g.telGestor||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // La hora límite la pedía ÚNICAMENTE "último aviso" (sit.hora), la única
  // situación que la declaraba. Retirada esa situación en v297, ninguna la
  // pide: ni visita, ni seguimiento, ni la notificación formal —cuyo único
  // plazo legítimo es el vencimiento de la oferta del PAX, que no es una
  // hora del día. Se deja la variable, vacía, porque el constructor la
  // recibe y una situación futura puede volver a levantar sit.hora.
  const horaLimiteLinea = '';

  // [CONSECUENCIAS PERMITIDAS] NO se arma aquí (v418): solo la usa el
  // respaldo del teléfono y obtenerConsecuenciasIA SORTEA en algunas
  // situaciones. Armado aquí, el servidor gastaría azar antes de
  // armarCobranza para un bloque que tira. Lo arma ia-mensajes.js justo
  // después de esta función, en el mismo lugar del sorteo que en la v417
  // (nada de lo que hay aquí sortea: entrada-cruda.mjs lo comprueba).
  const perfilPago = p.perfil(c); // solo calibra comunicación — nunca montos ni condiciones
  const bloqueAvance = obtenerBloqueAvanceIA(c, incluirMontoEfectivo);
  const bloqueNoRepetir = bloqueNoRepetirDesdeIA(leer(claveMemoriaIA.previo(clave, h.etapa)));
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
  const _esRecado = h.relacion === 'referencia';
  const _refTel = String(h.refTel == null ? '' : h.refTel).replace(/\D/g,'').slice(-10);
  const _claveRecado = _esRecado
    ? (_refTel.length===10 ? 'tel:'+_refTel : '')
    : claveHistorialDeIA(c, clave);
  const _turnosPersona = _claveRecado
    ? turnosVigentesIA(turnosDesdeIA(leer(claveMemoriaIA.historial(_claveRecado))), reloj.ahora)
    : [];
  const bloqueMisMensajes = _claveRecado ? bloqueMisMensajesDesdeIA(_turnosPersona) : '';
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
  const palancasGastadas = palancasDesdeIA(leer(claveMemoriaIA.palancas(_esRecado ? _claveVarRecado : clave)));
  // ── ESPACIO PROPIO PARA EL RECADO (v326) ─────────────────────────
  // 'ficha' guarda las aperturas de los mensajes al DEUDOR. Un recado
  // no puede leer de ahí —abre de otra manera y por otro motivo, así
  // que esas fórmulas no le dicen nada— ni escribir ahí, que fue por
  // lo que en v325 se apagó su registro del todo. Lo que faltaba no era
  // apagarlo: era darle su propio cajón. La función ya lo admite, el
  // primer parámetro ES el espacio.
  const bloqueVariedadF = bloqueVariedadDesdeIA(variedadDesdeIA(leer(claveMemoriaIA.variedad(_esRecado ? 'recado' : 'ficha'))));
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
  const _acuerdo = incluirMontoEfectivo ? p.acuerdo() : null;
  const bloqueAcuerdoF = (_acuerdo && _acuerdo.fechaTxt)
    ? construirBloqueAcuerdoIA({fechaTxt:String(_acuerdo.fechaTxt), montoTxt:String(_acuerdo.montoTxt||'')})
    : '';
  // ── EL RECADO NO RECIBE EL EXPEDIENTE ──────────────────────
  // construirBloqueDatosIA manda numero_cliente, dia_pago, cuota_semanal
  // y monto_en_atraso. A una referencia no se le puede decir ninguno de
  // los cuatro, y un dato que viaja es un dato que el modelo puede
  // escribir por accidente. Se le da otro bloque, no el mismo con
  // prohibiciones encima.
  const _refNombre = String(h.refNombre == null ? '' : h.refNombre).trim();
  const _refContexto = _esRecado ? String(h.refContexto == null ? '' : h.refContexto).trim() : '';
  const bloqueDatos = _esRecado
    ? construirBloqueDatosRecadoIA(c, firmaTelLinea, nombreGestor, _refNombre)
    : construirBloqueDatosIA(c, cuotaNum, saldoNum, telefono, nombreGestor, incluirMontoEfectivo, diasEfectivos, 'dias', montoPropuesto);

  // LO QUE VIAJA A armar-prompt, campo por campo y en el orden de la
  // v417: el servidor lo vuelve a arbitrar y lo arma con armarCobranza.
  const cuerpo = {
    cliente: c,
    opciones: {
      // Ya arbitrado. El servidor lo vuelve a arbitrar —encajar dos
      // veces da lo mismo— pero así los dos caminos parten del mismo
      // sitio y el diagnóstico del teléfono no miente sobre lo enviado.
      etapa:h.etapa, objetivo:_arb.objetivoEf, tono:_arb.presionEf,
      solucion:h.solucion, extension:_arb.extensionEf,
      relacion:h.relacion, sinCuenta:!String(c.numCliente||'').trim(),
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
      perfil: perfilPago, contexto: h.contexto, oferta: h.oferta,
      // Ya resuelto: armarCobranza no lee /compromisos, y decidir allí
      // qué acuerdo cuenta sería una segunda copia de la regla
      // esperando a desincronizarse. (En el modo crudo lo resuelve
      // desdeCrudoIA con acuerdoIncumplidoIA, ANTES de armarCobranza.)
      acuerdo: _acuerdo || null,
      telefono, nombreGestor, firmaTel: firmaTelLinea,
      horaLimite: horaLimiteLinea
    },
    memoria: { noRepetir: bloqueNoRepetir, variedad: bloqueVariedadF,
               misMensajes: bloqueMisMensajes, palancasGastadas,
               // v423: lo lee el prompt del gestor (netlify/lib/prompt-gestor.mjs)
               // para el cliente que no contesta; armarCobranza no lo usa. Solo
               // viaja si hay mensajes sin respuesta: sin ellos, la petición
               // queda idéntica a la de antes. (v467: con NO_CONTESTA_DE_LA_NOTA
               // ya no hace «no contesta»: la app no sabe si contestó; eso lo
               // dice la nota. Sigue viajando para el interruptor apagado.)
               ...(sinRespuestaDesdeIA(_turnosPersona) ? { sinRespuesta: sinRespuestaDesdeIA(_turnosPersona) } : {}) },
  };
  return {
    cuerpo,
    calc: {
      _arb, sit, pres, obj, etapaObj, tonoObj, solucionObj, lineasCustom, extensionInstr, esLargoFicha,
      cuotaNum, pagosHechos, montoManual, atrasoManual, sugeridoManual, saldoNum, montoPropuesto,
      incluirMontoEfectivo, diasEfectivos, nombreGestor, telControlaMx, telGestorFirma, firmaTelLinea,
      horaLimiteLinea, perfilPago, bloqueAvance, bloqueNoRepetir, _esRecado,
      _claveRecado, bloqueMisMensajes, _claveVarRecado, palancasGastadas, bloqueVariedadF, _acuerdo,
      bloqueAcuerdoF, _refNombre, _refContexto, bloqueDatos, telefono,
    },
  };
}

// ══════════════════════════════════════════════════════════════════
// LA NEGOCIACIÓN DE LA FICHA (cliente:negociar), PLANTILLA v1
// ══════════════════════════════════════════════════════════════════
// La hoja nativa genera la negociación con el panel v1 (ver _msgGenerar
// en index.html). Su plantilla vivía escrita dentro de ia-negociacion.js
// y por eso el servidor no la podía armar: aquí está tal cual, letra por
// letra, para que la usen el teléfono y armar-prompt (modo crudo).
// neg-libre-servidor.mjs la compara con la de la v417 con el azar
// sembrado. El panel v2 NO pasa por aquí: sigue en ia-negociacion.js.

/**
 * Lo que la negociación calcula antes de decidir panel, en su orden (el
 * azar se consume en este orden, y el orden es parte del resultado).
 *   hoja: entrada (lo que contestó), extension, monto (casilla), montoManual (texto)
 */
export function negociacionComunIA(p) {
  const c = p.cliente;
  const h = p.hoja || {};
  const leer = p.leer;
  const mensajeCliente = String(h.entrada == null ? '' : h.entrada).trim();

  const extObj = EXTENSIONES_NEGOCIACION_IA.find(e => e.v === h.extension) || EXTENSIONES_NEGOCIACION_IA[1];
  const extensionInstr = `El mensaje debe tener ${extObj.instr}.`;

  const cuotaNum = Math.round(c.cuotaSemanal || 0);
  const pagosHechos = c.pagosRealizados || 0;
  // Saldo blindado; el monto manual del panel principal manda si viene.
  const montoManualNeg=numeroDeCampoIA(h.montoManual);
  const saldoNum = montoManualNeg > 0 ? montoManualNeg : calcularSaldoConvenioIA(c);
  const incluirMontoEfectivoNeg = h.monto; // gobierna TODAS las cifras

  const semillaVariabilidad = obtenerSemillaVariabilidadNegociacionIA();
  const bloqueFewShot = obtenerEjemploFewShotNegociacionIA();
  const bloqueArgumentos = obtenerArgumentosNegociacionIA('tres o cuatro');
  const bloqueAlternativas = construirBloqueAlternativasNegociacionIA();
  const perfilPagoNeg = p.perfil(c);
  const bloquePerfilNeg = obtenerBloquePerfilNegociacionIA(c, perfilPagoNeg);   // solo comunicación, casos B/C
  const bloqueNoRepetirNeg = bloqueNoRepetirDesdeIA(leer(claveMemoriaIA.previo(p.clave, 'negociacion')));
  const esqueletoNeg = ESQUELETOS_NEG_IA[Math.floor(Math.random() * ESQUELETOS_NEG_IA.length)];
  const estiloAperturaN = estiloAleatorioIA(APERTURAS_ESTILO_NEG);
  const estiloCierreN = estiloAleatorioIA(CIERRES_ESTILO_NEG);
  const bloqueVariedadN = bloqueVariedadDesdeIA(variedadDesdeIA(leer(claveMemoriaIA.variedad('neg'))));
  const bloqueExcusa = mensajeCliente ? construirBloqueExcusaNegociacionIA(mensajeCliente) : '';
  // El historial se lee ANTES de registrar lo que contestó ahora: si no,
  // el mensaje de este turno entraría a su propio contexto.
  const _claveHistNeg = claveHistorialDeIA(c, p.clave);
  const bloqueHistorialNeg = bloqueHistorialDesdeIA(
    turnosVigentesIA(turnosDesdeIA(leer(claveMemoriaIA.historial(_claveHistNeg))), p.reloj.ahora));
  const bloqueDatos = construirBloqueDatosNegociacionIA(c, cuotaNum, saldoNum, incluirMontoEfectivoNeg);

  return {
    mensajeCliente, extObj, extensionInstr, cuotaNum, pagosHechos, montoManualNeg, saldoNum,
    incluirMontoEfectivoNeg, semillaVariabilidad, bloqueFewShot, bloqueArgumentos, bloqueAlternativas,
    perfilPagoNeg, bloquePerfilNeg, bloqueNoRepetirNeg, esqueletoNeg, estiloAperturaN, estiloCierreN,
    bloqueVariedadN, bloqueExcusa, _claveHistNeg, bloqueHistorialNeg, bloqueDatos,
  };
}

/** La plantilla v1 de la negociación, sin cambiar una letra. */
export function promptNegociacionV1IA({
  bloqueHistorialNeg, bloqueExcusa, bloquePerfilNeg, bloqueArgumentos, bloqueAvanceNeg,
  bloqueAlternativas, bloqueFewShot, bloqueNoRepetirNeg, bloqueVariedadN, incluirMontoEfectivoNeg,
  extensionInstr, semillaVariabilidad, esqueletoNeg, estiloAperturaN, estiloCierreN,
}) {
  return `[ROL] Eres el gestor de cobranza asignado a esta cuenta, y ya vienes conversando con este cliente por WhatsApp: él ya sabe quién eres, de qué empresa y de qué crédito se trata. En este mensaje tu papel es el de aliado: alguien que está de su lado y quiere ayudarlo a resolver su pago de la forma que más le convenga. Redacta UN SOLO mensaje de WhatsApp en español, listo para enviar, como el siguiente turno de esa conversación. No eres una IA ni te presentas como tal: eres el gestor.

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
${incluirMontoEfectivoNeg ? '- Si mencionas el saldo pendiente, preséntalo como lo que te aparece hoy (ej. "su cuenta muestra un saldo de $X"), nunca como cifra absoluta e indiscutible: si el cliente hizo un pago muy reciente aún no reflejado, el mensaje debe seguir siendo correcto. En el caso A del [TRIAJE OBLIGATORIO] no menciones el saldo en absoluto.' : '- En este mensaje está PROHIBIDO mencionar cualquier saldo pendiente, monto de atraso o total adeudado — no lo recibiste y no debes calcularlo ni deducirlo de otros datos. PROHIBIDO también mencionar cualquier otra cifra monetaria, incluida la cuota semanal: este mensaje va SIN cifras — ancla lo concreto en su día de pago.'}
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
}

/**
 * La negociación v1 entera, como la arma el teléfono desde la hoja:
 * lo común, el avance (con la casilla de la hoja) y la plantilla.
 */
export function negociacionV1IA(p) {
  const n = negociacionComunIA(p);
  const bloqueAvanceNeg = obtenerBloqueAvanceNegociacionIA(p.cliente, n.incluirMontoEfectivoNeg);
  const systemPrompt = promptNegociacionV1IA({ ...n, bloqueAvanceNeg });
  return { systemPrompt, userPrompt: n.bloqueDatos, calc: { ...n, bloqueAvanceNeg } };
}

// ══════════════════════════════════════════════════════════════════
// EL NÚMERO LIBRE (libre:cobrar) — Mensajes Directos desde la hoja
// ══════════════════════════════════════════════════════════════════
// Lo que generarMensajeDirecto arma con el mismo constructor que la
// ficha. NO es el camino 'libre' de armarCobranza: aquél se escribió
// para el panel v2 (ver neg-libre-servidor.mjs). Como la hoja manda lo
// del teléfono, el servidor arma ESTO. (Hasta la v420 diferían además en
// «Saber qué pasó»: aquí se mandaban los días de atraso. Ver diasEfectivos.)
/**
 *   hoja: nombre, telefono, detalle, lineas, monto, dias, cuenta, oferta
 *         (el texto de cada campo) y escena, resultado, presion,
 *         relacion, solucion, extension (los chips)
 */
export function libreIA(p) {
  const h = p.hoja || {};
  const g = p.gestor || {};
  const leer = p.leer;
  const reloj = p.reloj;
  // Los tres que generarMensajeDirecto lee y valida antes de llegar aquí.
  const nombre = String(h.nombre == null ? '' : h.nombre).trim();
  const telefono = String(h.telefono == null ? '' : h.telefono).trim();
  const detalle = String(h.detalle == null ? '' : h.detalle).trim();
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
  const lineasCustom=numeroDeCampoIA(h.lineas);

  // Tal como están guardados en el teléfono (localStorage), sin recortar.
  const nombreGestor=String(g.nombre||'').trim();
  const telControlaMx=String(g.telControlaMx||'').trim();
  const telGestorFirma=String(g.telGestor||'').trim();
  const firmaTelLinea=[telControlaMx,telGestorFirma].filter(Boolean).join(' - ');

  // Monto y días de atraso: opcionales y disponibles para cualquier motivo. Solo se pasan
  // al modelo si el usuario los llenó (a mano o por el escaneo PAX). Nunca se inventan ni se calculan.
  const montoManual=numeroDeCampoIA(h.monto);   // lector robusto: "1,500"/"$800" → número
  const diasManual=numeroDeCampoIA(h.dias);
  // ── EL ATRASO NO ENTRA DONDE NO SE AFIRMA EL IMPAGO ──────────────
  // El servidor ya lo filtraba (`o.etapa !== 'seguimiento'`) y el respaldo
  // del teléfono no: escribía `dias_de_atraso: 12` en "No sé si ya pagó",
  // que es LA situación cuya premisa es que no sabes si el cliente pagó.
  // Medido en el diferencial: mismo caso, dos mensajes, y el del teléfono
  // afirmaba un impago que el del servidor no afirmaba.
  // (diasEfectivos se calcula más abajo, junto al árbitro: necesita la
  // situación arbitrada para saber si la situación calla los días.)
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
  const _esRecadoVar = (h.relacion === 'referencia');
  const bloqueVariedadD = bloqueVariedadDesdeIA(variedadDesdeIA(leer(claveMemoriaIA.variedad(_esRecadoVar ? 'recado' : 'dir'))));
  // Anti-repetición para contactos de campo recurrentes, con clave por teléfono (no hay
  // cliente en DB). Reusa los helpers genéricos de la ficha.
  const _dirTel10 = telefono.replace(/\D/g,'').slice(-10);
  const bloqueNoRepetirDir = bloqueNoRepetirDesdeIA(leer(claveMemoriaIA.previo('dir:'+_dirTel10, 'directo')));
  // Memoria de conversación por número (misma llave que la ficha de cliente, ver claveHistorialIA):
  // el ida-y-vuelta real da coherencia, y los mensajes ya enviados se prohíben como fórmulas quemadas.
  // (La ficha del contacto —guardarContactoDesdeFormulario— la guarda el
  // teléfono antes de llamar aquí: es una escritura.)
  const _claveHistDir = 'tel:'+_dirTel10;
  const bloqueMisMensajesDir = bloqueMisMensajesDesdeIA(turnosVigentesIA(turnosDesdeIA(leer(claveMemoriaIA.historial(_claveHistDir))), reloj.ahora));
  // ── LA ROTACIÓN DE PALANCAS ESTABA MUERTA POR EL CAMINO NORMAL ───
  // Se leían para el respaldo y NO se mandaban en `memoria`, así que el
  // servidor —que es quien contesta casi siempre— sorteaba con la bolsa
  // completa. Y las que sí se guardaban como gastadas eran las del
  // teléfono, que nadie había usado. Medido: con la memoria puesta, la
  // palanca repetida cae 57–60%; sin ella, no cae nada.
  // Y las palancas igual: por teléfono para el deudor, en la bolsa común
  // para el recado. Ver la nota de arriba y la de ia-mensajes.js.
  const _claveVarD = _esRecadoVar ? 'recado' : _claveHistDir;
  const _palancasGastadasDir = palancasDesdeIA(leer(claveMemoriaIA.palancas(_claveVarD)));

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
    etapa: h.escena, objetivo: h.resultado,
    presion: h.presion, extension: h.extension
  });
  // ── v421 · «SABER QUÉ PASÓ» TAMBIÉN CALLA LOS DÍAS AQUÍ ──────────
  // La situación declara `sinDias` (v406, ia-nucleo.js): su dato es el
  // monto, y contar días o semanas es reclamar. La ficha y armarCobranza
  // lo respetaban "en las tres variantes"; el número libre no, y mandaba
  // dias_de_atraso en ese mensaje. Se alinea con la ficha, que es la que
  // sigue la decisión de la v406 (y dialogo.mjs la vigila en las dos).
  const diasEfectivos = (h.escena!=='seguimiento' && !_arbD.sit.sinDias && diasManual>0) ? diasManual : 0;
  const _presD = PRESIONES_V2.find(x=>x.v===_arbD.presionEf) || PRESIONES_V2[1];
  const _objD  = OBJETIVOS_V2.find(x=>x.v===_arbD.objetivoEf) || OBJETIVOS_V2[0];
  const _solD  = SOLUCIONES_IA.find(x=>x.v===h.solucion) || SOLUCIONES_IA[0];
  // La EFECTIVA, no la elegida: la notificación formal declara piso de
  // extensión y este camino lo ignoraba, igual que lo ignoraba la ficha.
  const _extD  = extensionDeV2(EXTENSIONES_IA, _arbD.extensionEf) || EXTENSIONES_IA[1];
  const _extInstrD = (lineasCustom>0)
    ? `El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom===1?'':'s'} (ni más ni menos).`
    : `El mensaje debe tener ${_extD.instr}.`;
  const _cuentaD = String(h.cuenta||'').trim();
  // La oferta autorizada del PAX. El constructor la convierte en
  // [OFERTA AUTORIZADA POR PAX] y decide su forma según si el mensaje es
  // corto, si es documento y si puede afirmar el adeudo — igual que en la
  // ficha. Aquí solo se lee y se pasa: quien sabe cómo se escribe es el
  // constructor, no la pantalla.
  const _ofertaD = String(h.oferta||'').trim();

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
    relacion: h.relacion,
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
  const _esRecadoD = (h.relacion === 'referencia');
  const userPrompt = _esRecadoD
    ? construirBloqueDatosRecadoIA(_cliLibre, firmaTelLinea, nombreGestor)
    : construirBloqueDatosIA(
        _cliLibre, 0, montoManual, telefono, nombreGestor,
        montoManual > 0, diasEfectivos, 'dias'
      );
  const turnosFewShot = [{role:'user', parts:[{text:userPrompt}]}];
  return {
    systemPrompt, userPrompt, turnosFewShot,
    palancas: construirSystemPromptV2IA.ultimasPalancas || [],
    calc: {
      nombre, telefono, detalle, lineasCustom, nombreGestor, firmaTelLinea, montoManual, diasManual,
      diasEfectivos, _esRecadoVar, _esRecadoD, _dirTel10, _claveHistDir, _claveVarD, _cuentaD, _ofertaD,
      bloqueVariedadD, bloqueNoRepetirDir, bloqueMisMensajesDir, _palancasGastadasDir, _arbD,
    },
  };
}

// ══════════════════════════════════════════════════════════════════
// LA NEGOCIACIÓN DIRECTA (libre:negociar) — v419
// ══════════════════════════════════════════════════════════════════
// Lo que generarNegociacionDirecto (ia-directos.js) calcula antes de pedir
// el mensaje, en su orden. El teléfono manda al servidor la entrada YA
// armada (tipo 'negociacionDirecta', con los bloques de memoria hechos);
// la hoja de Kotlin manda lo crudo y esto arma la misma entrada. El
// prompt lo arma armarNegociacionDirecta, el mismo que ya servía al
// teléfono (legal-negdir-servidor.mjs lo compara con el del teléfono).
/**
 *   hoja: nombre, telefono, entrada (lo que contestó), extension, monto
 *         (la casilla), montoTexto (el campo de monto), dias (solo para la
 *         ficha del número, que es una escritura)
 */
export function negociacionDirectaIA(p) {
  const h = p.hoja || {};
  const leer = p.leer;
  const reloj = p.reloj;
  const txt = x => String(x == null ? '' : x);
  const nombre = txt(h.nombre).trim();
  const telefono = txt(h.telefono).trim();
  // Los avisos de generarNegociacionDirecto: la hoja los pide antes, así
  // que aquí solo llegan con un crudo mal armado.
  if (!nombre) throw new Error('Escribe el nombre de la persona.');
  const tel10 = telefono.replace(/\D/g, '').slice(-10);
  if (tel10.length < 10) throw new Error('Escribe un teléfono válido (10 dígitos).');
  const turnos = () => turnosVigentesIA(turnosDesdeIA(leer(claveMemoriaIA.historial('tel:' + tel10))), reloj.ahora);
  let dijo = txt(h.entrada).trim();
  // Último recurso: lo último que dijo la persona, si hay conversación guardada.
  const dijoDelHistorial = !dijo;
  if (!dijo) {
    const t = turnos().filter(x => x && x.quien === 'cliente');
    dijo = t.length ? t[t.length - 1].texto : '';
  }
  if (!dijo) throw new Error('No hay nada que responder: escanea la conversación o pega lo que te contestó.');
  // Cifras: solo lo capturado a mano o por escaneo PAX. Nunca calculadas.
  const montoNum = numeroDeCampoIA(h.montoTexto);
  const incluirMonto = !!h.monto && montoNum > 0;
  // Historial ANTES de registrar el turno de este mensaje (eso es una escritura).
  const bloqueHistorial = bloqueHistorialDesdeIA(turnos());
  const noRepetir = bloqueNoRepetirDesdeIA(leer(claveMemoriaIA.previo('dir:' + tel10, 'negociacion')));
  const variedad = bloqueVariedadDesdeIA(variedadDesdeIA(leer(claveMemoriaIA.variedad('neg'))));
  return {
    entrada: {
      tipo: 'negociacionDirecta', cliente: {},
      opciones: { nombre, dijo, extension: h.extension, incluirMonto, monto: montoNum },
      memoria: { noRepetir, variedad, historial: bloqueHistorial },
    },
    calc: { nombre, tel10, dijo, dijoDelHistorial, incluirMonto, montoNum },
  };
}

// ══════════════════════════════════════════════════════════════════
// LA RESPUESTA LEGAL (responder) — v419
// ══════════════════════════════════════════════════════════════════
// Lo que generarRespuestaLegal (ia-legal.js) arma antes de pedir: el tono,
// la extensión (o las líneas exactas) y la firma. El prompt lo arma
// armarLegal con construirPromptLegal, el mismo del teléfono.
/**
 *   hoja: entrada (el mensaje del cliente), tono, extension, lineas (texto)
 *   gestor: telControlaMx, telGestor tal como se guardaron
 */
export function legalIA(p) {
  const h = p.hoja || {};
  const g = p.gestor || {};
  const mensajeCliente = String(h.entrada == null ? '' : h.entrada).trim();
  if (!mensajeCliente) throw new Error('Pega primero el mensaje del cliente.');
  const tonoObj = TONOS_IA.find(t => t.v === h.tono) || TONOS_IA[0];
  const lineasCustom = numeroDeCampoIA(h.lineas);
  let extensionInstr;
  if (lineasCustom && lineasCustom > 0) {
    extensionInstr = `El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom === 1 ? '' : 's'} (ni más ni menos).`;
  } else {
    const extObj = EXTENSIONES_IA.find(e => e.v === h.extension);
    extensionInstr = `El mensaje debe tener ${extObj ? extObj.instr : '4 a 6 líneas'}.`;
  }
  const telControlaMx = String(g.telControlaMx || '').trim();
  const telGestorFirma = String(g.telGestor || '').trim();
  const firmaTelLinea = [telControlaMx, telGestorFirma].filter(Boolean).join(' - ');
  return {
    entrada: { tipo: 'legal', cliente: {}, opciones: { mensajeCliente, tonoInstr: tonoObj.instr, extensionInstr, firmaTelLinea } },
    calc: { mensajeCliente, lineasCustom, extensionInstr, firmaTelLinea },
  };
}

// ══════════════════════════════════════════════════════════════════
// LAS DOS PREGUNTAS DEL RECADO ANTES DE GENERAR — v419
// ══════════════════════════════════════════════════════════════════
// _msgValidar (index.html) paraba el recado en dos casos que solo el
// motor sabe reconocer: un nombre de referencia que le contaría el asunto
// a un tercero (revisarNombreRefIA) y una nota que dice que esa persona
// pidió que no se le escriba (leerNotaRecadoIA). Kotlin valida todo lo
// demás él mismo; estas dos las pide al servidor en el mismo viaje
// (`validar` en el crudo) para no llevar una segunda copia de las listas
// del motor. Si alguna para, armar-prompt contesta el aviso SIN llamar a
// Gemini, con el mismo texto que la hoja de JS.
export function precondicionCrudoIA(validar) {
  if (!validar || typeof validar !== 'object') return '';
  const m = revisarNombreRefIA(validar.refNombre == null ? '' : validar.refNombre).motivo;
  if (m) return 'Quita "' + m + '" del nombre de la referencia: esa palabra le contaría el asunto a alguien que no debe nada. Solo el nombre con el que la vas a saludar.';
  const f = leerNotaRecadoIA(validar.refContexto == null ? '' : validar.refContexto).freno;
  if (f) return f;
  return '';
}

// ══════════════════════════════════════════════════════════════════
// EL MODO CRUDO: DE LOS DATOS TAL CUAL A LA ENTRADA
// ══════════════════════════════════════════════════════════════════
// Lo que manda el teléfono (y mandará Kotlin):
//   { v: 1, tipo: 'cobranza' | 'negociacion' | 'libre',
//     cliente,       el cliente como está en Firebase (sin cliente en 'libre')
//     clave,         su clave de Firebase
//     hoja,          lo elegido en la hoja (ver cada función de arriba)
//     gestor: { nombre, telControlaMx, telGestor, ahora, zona },
//     memoria,       { claveGuardada: textoGuardado | null } — las que se leen
//     compromisos }  { clave: compromiso } de este cliente (solo 'cobranza')
//
// Devuelve { entrada, prompts }:
//   entrada   lo que el teléfono le habría mandado a armar-prompt (tipo,
//             cliente, opciones, memoria, revision). Con eso el servidor
//             revisa con las mismas opciones (recetaDelTelefono).
//   prompts   null en 'cobranza' (lo arma armarCobranza, como siempre);
//             en 'negociacion' y 'libre', los prompts del teléfono.
// Un crudo que no se entiende LANZA: armar-prompt contesta 400 con el
// motivo y el teléfono arma el suyo, que es el respaldo de siempre.
//
// v419 · LA HOJA DE KOTLIN MANDA TODO CRUDO. Dos tipos más —los que el
// teléfono sigue mandando ya armados—:
//   'negociacionDirecta'  el número libre que negocia (negociacionDirectaIA)
//   'legal'               la respuesta legal (legalIA)
// y tres campos opcionales del crudo que solo manda Kotlin:
//   validar  { refNombre, refContexto }  las dos preguntas del recado
//            (precondicionCrudoIA); si una para, `aviso` trae el texto
//   build    el BUILD_IA del APK, para la línea de diagnóstico
// Y devuelve además, para que el servidor diga qué escribir y qué pintar:
//   calc            lo que calculó la entrada (las llaves de la memoria,
//                   las cifras que enseña el diagnóstico)
//   clienteEscrito  las cifras que la ficha guarda en el cliente
//                   (pagosAGuardarIA), o null: el teléfono las escribe al
//                   generar; con Kotlin, las escribe Kotlin con esto
//   aviso           '' o por qué no se genera
// Los mensajes del gestor seguidos sin respuesta de esa persona (v424).
function _sinRespuestaLibre(leer, claveHist, reloj) {
  if (!claveHist || claveHist === 'tel:') return 0;
  return sinRespuestaDesdeIA(turnosVigentesIA(turnosDesdeIA(leer(claveMemoriaIA.historial(claveHist))), reloj.ahora));
}

export function desdeCrudoIA(crudo) {
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) throw new Error('el crudo no es un objeto');
  if (crudo.v !== 1) throw new Error('versión de crudo desconocida (' + String(crudo.v) + ')');
  const g = (crudo.gestor && typeof crudo.gestor === 'object') ? crudo.gestor : {};
  const reloj = relojEnZonaIA(g.ahora, g.zona);
  const mem = (crudo.memoria && typeof crudo.memoria === 'object') ? crudo.memoria : {};
  const leer = k => (Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null);
  const hoja = (crudo.hoja && typeof crudo.hoja === 'object') ? crudo.hoja : {};

  if (crudo.tipo === 'cobranza' || crudo.tipo === 'negociacion') {
    if (!crudo.cliente || typeof crudo.cliente !== 'object') throw new Error('falta el cliente');
  }

  if (crudo.tipo === 'cobranza') {
    let clienteEscrito = null;
    const e = entradaCobranzaIA({
      cliente: crudo.cliente, clave: crudo.clave, hoja, gestor: g, reloj, leer,
      perfil: c => calidadPagoIA(c, reloj),
      acuerdo: () => acuerdoIncumplidoIA(crudo.compromisos, crudo.clave, reloj),
      alGuardarPagos: datos => { clienteEscrito = { ...datos }; },
    });
    return { entrada: { tipo: 'cobranza', ...e.cuerpo }, prompts: null, calc: e.calc, clienteEscrito,
             aviso: precondicionCrudoIA(crudo.validar) };
  }

  if (crudo.tipo === 'negociacion') {
    const n = negociacionV1IA({
      cliente: crudo.cliente, clave: crudo.clave, hoja, reloj, leer,
      perfil: c => calidadPagoIA(c, reloj),
    });
    const k = n.calc;
    return {
      // Lo que la revisión del servidor necesita, con los nombres de la
      // negociación v2 (recetaDelTelefono 'negociacion'): la receta es la
      // misma porque la revisión del teléfono es la misma en los dos paneles.
      entrada: {
        tipo: 'negociacion', cliente: crudo.cliente,
        opciones: { incluirMonto: k.incluirMontoEfectivoNeg, montoManual: k.saldoNum,
                    ofertaPax: hoja.ofertaPax, extension: hoja.extension, perfil: k.perfilPagoNeg },
        memoria: { noRepetir: k.bloqueNoRepetirNeg, variedad: k.bloqueVariedadN, historial: k.bloqueHistorialNeg },
        revision: { montoManualFicha: k.montoManualNeg },
      },
      prompts: { systemPrompt: n.systemPrompt, userPrompt: n.userPrompt },
      calc: k, clienteEscrito: null, aviso: '',
    };
  }

  if (crudo.tipo === 'libre') {
    const l = libreIA({ hoja, gestor: g, reloj, leer });
    const k = l.calc;
    return {
      // El cuerpo que manda generarMensajeDirecto al servidor, para que la
      // receta 'libre' saque las mismas opciones que su revisión local.
      entrada: {
        tipo: 'cobranza', cliente: { nombre: k.nombre, numCliente: k._cuentaD },
        opciones: {
          variante: 'libre', nombre: k.nombre, nombreGestor: k.nombreGestor, firmaTel: k.firmaTelLinea,
          telefono: k.telefono, etapa: hoja.escena, objetivo: hoja.resultado, tono: hoja.presion,
          relacion: hoja.relacion, solucion: hoja.solucion, extension: hoja.extension,
          lineas: (k.lineasCustom > 0 ? k.lineasCustom : 0), contexto: k.detalle,
          incluirMonto: k.montoManual > 0, notaRecado: k._esRecadoVar ? k.detalle : '',
          oferta: k._ofertaD, montoManual: k.montoManual, atraso: k.diasEfectivos, sinCuenta: !k._cuentaD,
        },
        memoria: { noRepetir: k.bloqueNoRepetirDir, variedad: k.bloqueVariedadD,
                   misMensajes: k.bloqueMisMensajesDir, palancasGastadas: k._palancasGastadasDir,
                   // v424: el prompt del gestor también escribe el número libre y
                   // necesita saber si esa persona no contesta (como la ficha).
                   // Solo viaja si hay mensajes sin respuesta.
                   ...(_sinRespuestaLibre(leer, k._claveHistDir, reloj) ? { sinRespuesta: _sinRespuestaLibre(leer, k._claveHistDir, reloj) } : {}) },
      },
      // `contents` con role:'user', como el respaldo del teléfono.
      prompts: { systemPrompt: l.systemPrompt, userPrompt: l.userPrompt, contents: l.turnosFewShot, palancas: l.palancas },
      calc: k, clienteEscrito: null, aviso: '',
    };
  }

  // v419: la hoja de Kotlin. El prompt lo arma el armador de siempre del
  // tipo (armarNegociacionDirecta, armarLegal) con esta entrada.
  if (crudo.tipo === 'negociacionDirecta') {
    const d = negociacionDirectaIA({ hoja, reloj, leer });
    return { entrada: d.entrada, prompts: null, calc: d.calc, clienteEscrito: null, aviso: '' };
  }

  if (crudo.tipo === 'legal') {
    const d = legalIA({ hoja, gestor: g });
    return { entrada: d.entrada, prompts: null, calc: d.calc, clienteEscrito: null, aviso: '' };
  }

  throw new Error('tipo de crudo desconocido (' + String(crudo.tipo) + ')');
}
