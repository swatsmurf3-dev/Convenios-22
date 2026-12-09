// ═══════════════════════════════════════════════════════════════
// ia-salida.js — LO QUE DEJA UNA GENERACIÓN, SIN NAVEGADOR (v419)
// ═══════════════════════════════════════════════════════════════
//
// QUÉ ES
// Dos cosas que hasta la v418 solo sabía hacer el teléfono, dentro de
// cada generador (ia-mensajes.js, ia-negociacion.js, ia-directos.js):
//
//   1. LA MEMORIA QUE SE ESCRIBE. Tras pedir un mensaje el teléfono
//      guarda el previo de la situación (iaPrevMsg:), las aperturas y
//      cierres (iaVar:), las palancas gastadas (iaPalancas:), la ficha del
//      número (iaContacto:) y el turno del cliente (iaHistorial:), y al
//      leer el historial purga lo vencido.
//   2. LA LÍNEA DE DIAGNÓSTICO bajo el mensaje (y el bloque copiable de
//      la ficha).
//
// Paso 5 de MIGRACION.md: la hoja Mensaje pide el mensaje desde Kotlin,
// sin JS. Kotlin no lleva el motor: el servidor le devuelve, en el modo
// `crudo` de armar-prompt, las escrituras de memoria (`memoriaEscrita`)
// y el diagnóstico, y Kotlin solo los guarda y los pinta. Para que sean
// LAS MISMAS que hace el teléfono, las funciones de aquí son las que usa
// el teléfono: ia-mensajes.js y compañía las llaman con su memoria de
// siempre (memoriaIA) y el servidor con una memoria de trabajo armada con
// la que viaja en el crudo.
//
// Módulo PURO: sin DOM, sin window, sin localStorage. Lo que lee y
// escribe entra como parámetro: `m` es cualquier cosa con leer(k),
// escribir(k, v) y borrar(k); `ahora` es una función que da los ms de
// "ahora" (el teléfono pasa Date.now; el servidor, el "ahora" que mandó
// el teléfono). Viaja al servidor en included_files de netlify.toml.
//
// herramientas/memoria-escrita.mjs corre los generadores REALES del
// teléfono contra armar-prompt y exige que la memoria que queda sea la
// misma, palancas incluidas (v421: ya no hay diferencia declarada, ver
// escriturasDeGenerarIA).
// ═══════════════════════════════════════════════════════════════

import {
  claveMemoriaIA, variedadDesdeIA, variedadConTextoIA, turnosDesdeIA, turnosVigentesIA,
  palancasConVueltaIA, HISTORIAL_IA_MAX_DIAS,
} from './ia-entrada.js';

// ══════════════════════════════════════════════════════════════════
// LAS ESCRITURAS DE SIEMPRE (las del teléfono, sin cambiar una coma)
// ══════════════════════════════════════════════════════════════════
// Cada una es el cuerpo de su gemela de ia-mensajes.js tal como estaba
// en la v418, con la memoria y el reloj como parámetros. `alFallar`
// (opcional) recibe lo que antes iba a window._traza.

// TURNOS: 20 (ver la historia en ia-mensajes.js, junto a
// agregarTurnoHistorialIA). Se mudó aquí en la v419 porque el servidor
// recorta igual.
export const HISTORIAL_IA_MAX_TURNOS = 20;
export const CONTACTO_IA_PREFIJO = 'iaContacto:';

const _nada = () => {};

/** variedadRegistrarIA: la memoria de aperturas y cierres de `tool`. */
export function registrarVariedadIA(m, tool, texto, alFallar) {
  try {
    const v = variedadConTextoIA(variedadDesdeIA(m.leer(claveMemoriaIA.variedad(tool))), texto);
    if (!v) return;
    m.escribir(claveMemoriaIA.variedad(tool), JSON.stringify(v));
  } catch (err) { (alFallar || _nada)('variedadRegistrarIA', err); }
}

/** guardarPrevMsgIA: el último mensaje a esta clave en esta situación. */
export function guardarPrevIA(m, clave, etapa, texto, alFallar) {
  try { m.escribir(claveMemoriaIA.previo(clave, etapa), String(texto).slice(0, 500)); }
  catch (err) { (alFallar || _nada)('guardarPrevMsgIA', err); }
}

/** _historialIAEscribir: la lista entera, o borrar la clave si quedó vacía. */
export function escribirHistorialIA(m, clave, turnos, alFallar) {
  try {
    if (turnos.length) m.escribir(claveMemoriaIA.historial(clave), JSON.stringify(turnos));
    else m.borrar(claveMemoriaIA.historial(clave));
  } catch (err) { (alFallar || _nada)('_historialIAEscribir', err); }
}

/**
 * leerHistorialIA: lee y PURGA en el mismo paso (lo vencido se reescribe
 * al momento). Lanza si lo guardado no es una lista, como en la v418.
 */
export function purgarHistorialIA(m, clave, ahora, alFallar) {
  const turnos = turnosDesdeIA(m.leer(claveMemoriaIA.historial(clave)));
  const vigentes = turnosVigentesIA(turnos, ahora());
  if (vigentes.length !== turnos.length) escribirHistorialIA(m, clave, vigentes, alFallar);
  return vigentes;
}

/** agregarTurnoHistorialIA: un turno más, sin duplicar el último. */
export function agregarTurnoIA(m, clave, quien, texto, ahora, alFallar) {
  texto = String(texto || '').trim(); if (!texto) return;
  const turnos = purgarHistorialIA(m, clave, ahora, alFallar);
  const ultimo = turnos[turnos.length - 1];
  // Evita duplicar si se regenera sin cambiar el texto pegado, o se manda dos veces seguidas.
  if (ultimo && ultimo.quien === quien && ultimo.texto === texto) return;
  turnos.push({ quien, texto: texto.slice(0, 600), fecha: ahora() });
  while (turnos.length > HISTORIAL_IA_MAX_TURNOS) turnos.shift();
  escribirHistorialIA(m, clave, turnos, alFallar);
}

/** guardarPalancasGastadasIA: las palancas de las dos últimas vueltas. */
export function guardarPalancasIA(m, clave, usadas, alFallar) {
  if (!clave || !Array.isArray(usadas) || !usadas.length) return;
  try {
    const vueltas = palancasConVueltaIA(m.leer(claveMemoriaIA.palancas(clave)), usadas);
    m.escribir(claveMemoriaIA.palancas(clave), JSON.stringify(vueltas));
  } catch (err) { (alFallar || _nada)('guardarPalancas', err); }
}

/** leerContactoIA: la ficha del número, o null (la vencida se borra). */
export function leerContactoIA(m, clave, ahora) {
  if (!clave) return null;
  try {
    const raw = m.leer(CONTACTO_IA_PREFIJO + clave);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const limite = ahora() - HISTORIAL_IA_MAX_DIAS * 24 * 60 * 60 * 1000;
    if (!d || !d.actualizado || d.actualizado < limite) { m.borrar(CONTACTO_IA_PREFIJO + clave); return null; }
    return d;
  } catch (e) { return null; }
}

/** guardarContactoIA: fusiona; un dato vacío nunca pisa uno bueno. */
export function guardarContactoIA(m, clave, datos, ahora, alFallar) {
  if (!clave || !datos) return;
  try {
    const prev = leerContactoIA(m, clave, ahora) || {};
    const out = { ...prev };
    for (const k of ['nombre', 'monto', 'dias', 'numCliente']) {
      const v = datos[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') out[k] = String(v).trim().slice(0, 120);
    }
    out.actualizado = ahora();
    m.escribir(CONTACTO_IA_PREFIJO + clave, JSON.stringify(out));
  } catch (err) { (alFallar || _nada)('guardarContactoIA', err); }
}

/**
 * guardarContactoDesdeFormulario de ia-directos.js, con los tres campos ya
 * leídos: lo capturado queda recuperable por teléfono.
 */
export function guardarContactoDelFormularioIA(m, tel10, nombre, monto, dias, ahora, alFallar) {
  if (!tel10 || tel10.length < 10) return;
  const val = x => String(x == null ? '' : x).trim();
  guardarContactoIA(m, 'tel:' + tel10, { nombre: val(nombre), monto: val(monto), dias: val(dias) }, ahora, alFallar);
}

// ══════════════════════════════════════════════════════════════════
// LA MEMORIA DE TRABAJO (el servidor)
// ══════════════════════════════════════════════════════════════════
/**
 * Una memoria sobre lo que llegó en el crudo: lee de ahí (o de lo ya
 * escrito en esta vuelta) y apunta los cambios. `cambios` es lo que
 * Kotlin tiene que guardar: {clave: texto | null}, null = borrar.
 */
export function memoriaDeTrabajoIA(guardada) {
  const base = (guardada && typeof guardada === 'object') ? guardada : {};
  const cambios = {};
  const tiene = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  return {
    cambios,
    leer(k) {
      if (tiene(cambios, k)) return cambios[k];
      return tiene(base, k) && typeof base[k] === 'string' ? base[k] : null;
    },
    escribir(k, v) { cambios[k] = String(v); },
    borrar(k) { cambios[k] = null; },
  };
}

// ══════════════════════════════════════════════════════════════════
// QUÉ ESCRIBE CADA GENERADOR (el orden del teléfono)
// ══════════════════════════════════════════════════════════════════
/**
 * Las claves que las escrituras leen y la entrada NO: el crudo que manda
 * Kotlin tiene que traerlas, o la fusión se haría contra nada.
 *   libre                la ficha del número (las palancas se guardan en
 *                        la misma llave de la que las lee la entrada, así
 *                        que ya viajan: v421)
 *   negociacionDirecta   la ficha del número
 */
export function clavesParaEscribirIA(tipo, calc) {
  const k = calc || {};
  if (tipo === 'libre') {
    return (k._dirTel10 && k._dirTel10.length === 10) ? [CONTACTO_IA_PREFIJO + 'tel:' + k._dirTel10] : [];
  }
  if (tipo === 'negociacionDirecta') {
    return (k.tel10 && k.tel10.length === 10) ? [CONTACTO_IA_PREFIJO + 'tel:' + k.tel10] : [];
  }
  return [];
}

/**
 * Lo que el teléfono deja en la memoria alrededor de UNA generación
 * servida por armar-prompt, en su orden:
 *
 *   cobranza            purga del historial leído · palancas del servidor
 *                       (si Gemini contestó) · previo + variedad ('ficha'),
 *                       o solo variedad ('recado') en un recado
 *   negociacion         purga · turno del cliente (lo que pegó) · previo +
 *                       variedad ('neg')
 *   libre               ficha del número · purga · palancas del servidor ·
 *                       previo ('directo') + variedad ('dir' o 'recado')
 *   negociacionDirecta  ficha del número · purga · turno del cliente ·
 *                       previo ('negociacion') + variedad ('neg')
 *   legal               nada
 *
 * LAS PALANCAS GIRAN UNA VEZ (v421). Hasta la v420 el teléfono giraba dos
 * veces: las de SU prompt de respaldo, justo al armarlo (aunque no se
 * mandara), y luego las del servidor. Y en el recado del número libre
 * las leía de la bolsa 'recado' y las guardaba con la llave del teléfono.
 * Ahora el teléfono y esto giran solo las del prompt que escribió el
 * mensaje, en la misma llave de la que se leyeron. memoria-escrita.mjs lo
 * comprueba sin excepciones.
 *
 * @param {object} p
 *   tipo, hoja, clave     los del crudo
 *   calc                  lo que calculó la entrada (desdeCrudoIA)
 *   m                     la memoria (memoriaDeTrabajoIA)
 *   ahora                 función → ms
 *   geminiOk              Gemini contestó sin error (el teléfono guarda las
 *                         palancas solo entonces)
 *   palancas              las del prompt que escribió el mensaje
 *   texto                 lo que escribió la PRIMERA vuelta ('' = no hubo
 *                         mensaje: el teléfono no guarda previo ni variedad)
 * @returns {number} los turnos del historial al terminar (negociacionDirecta:
 *          lo que dice su línea de diagnóstico)
 */
export function escriturasDeGenerarIA(p) {
  const { tipo, calc, m, ahora } = p;
  const h = p.hoja || {};
  const k = calc || {};
  const texto = String(p.texto || '');
  const palancasOk = p.geminiOk && Array.isArray(p.palancas);
  if (tipo === 'cobranza') {
    if (k._claveRecado) purgarHistorialIA(m, k._claveRecado, ahora);
    if (palancasOk) guardarPalancasIA(m, k._esRecado ? k._claveVarRecado : p.clave, p.palancas);
    if (texto) {
      if (k._esRecado) registrarVariedadIA(m, 'recado', texto);
      else { guardarPrevIA(m, p.clave, h.etapa, texto); registrarVariedadIA(m, 'ficha', texto); }
    }
    return 0;
  }
  if (tipo === 'negociacion') {
    purgarHistorialIA(m, k._claveHistNeg, ahora);
    if (k.mensajeCliente) agregarTurnoIA(m, k._claveHistNeg, 'cliente', k.mensajeCliente, ahora);
    if (texto) { guardarPrevIA(m, p.clave, 'negociacion', texto); registrarVariedadIA(m, 'neg', texto); }
    return 0;
  }
  if (tipo === 'libre') {
    guardarContactoDelFormularioIA(m, k._dirTel10, h.nombre, h.monto, h.dias, ahora);
    purgarHistorialIA(m, 'tel:' + k._dirTel10, ahora);
    // v421: la llave de la que se leyeron (en un recado, la bolsa 'recado').
    if (palancasOk) guardarPalancasIA(m, k._claveVarD, p.palancas);
    if (texto) { guardarPrevIA(m, 'dir:' + k._dirTel10, 'directo', texto); registrarVariedadIA(m, k._esRecadoVar ? 'recado' : 'dir', texto); }
    return 0;
  }
  if (tipo === 'negociacionDirecta') {
    const clave = 'tel:' + k.tel10;
    guardarContactoDelFormularioIA(m, k.tel10, h.nombre, h.montoTexto, h.dias, ahora);
    purgarHistorialIA(m, clave, ahora);
    // Si lo que contestó venía vacío, se tomó del historial: se vuelve a leer, como allá.
    if (k.dijoDelHistorial) purgarHistorialIA(m, clave, ahora);
    agregarTurnoIA(m, clave, 'cliente', k.dijo, ahora);
    if (texto) { guardarPrevIA(m, 'dir:' + k.tel10, 'negociacion', texto); registrarVariedadIA(m, 'neg', texto); }
    return purgarHistorialIA(m, clave, ahora).length;
  }
  return 0;
}

// ══════════════════════════════════════════════════════════════════
// EL DIAGNÓSTICO
// ══════════════════════════════════════════════════════════════════
// ── DIAGNÓSTICO COPIABLE (v379, mudado aquí en la v419) ─────────────
// La historia está en ia-mensajes.js. Se mudó sin cambios: el servidor
// arma el mismo bloque para la hoja de Kotlin.
//
// La HUELLA es un hash del prompt que de verdad se mandó. Dos
// generaciones con la misma huella recibieron instrucciones idénticas:
// si moviste un chip entre las dos, ese chip no movió nada.
export function huellaIA(t) {
  let h = 5381; const x = String(t || '');
  for (let i = 0; i < x.length; i++) h = ((h * 33) ^ x.charCodeAt(i)) >>> 0;
  return h.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

// Marca el chip cuyo valor efectivo NO es el que se eligió.
function _chipIA(etiqueta, pedido, efectivo) {
  const p = String(pedido == null ? '—' : pedido), e = String(efectivo == null ? '—' : efectivo);
  return '  ' + etiqueta.padEnd(11) + (p === e ? p : p + ' → ' + e + '   <-- SOBRESCRITO');
}

export function armarDiagnosticoIA(d) {
  const prompt = String(d.prompt || '');
  // {2,} y no {3,}: con {3,} se perdían [ROL] y [LEY], que son
  // justamente los dos que hay que ver de un vistazo.
  const bloques = prompt.match(/\[[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ ,ÍÓ\/·-]{2,}\]/g) || [];
  // El ángulo se escribe de dos formas según el camino, y en extensión
  // corta el motor lo OMITE a propósito. Se distingue "no lo hay" de "no
  // lo encontré": si no casa ninguna forma pero el prompt es corto, es lo
  // primero, y decirlo mal manda a buscar un fallo que no existe.
  const mAng = prompt.match(/te apoyas sobre todo en ([^\n.]{10,150})/i)
            || prompt.match(/Apóyate sobre todo en ([^\n.]{10,150})/i)
            || prompt.match(/\[POR DÓNDE ENTRAS ESTA VEZ\]\s*([^\n]{10,150})/);
  const mEj  = prompt.match(/\[ASÍ SUENA\][^\n]*\n(.{0,90})/);
  // v521 · Con el prompt maestro, la estrategia de verdad en lugar del SORTEO del motor de la v509, y la
  // extensión que usó (Angel: «extensión detallado → largo SOBRESCRITO» engañaba). v522: sin campaña, la
  // estrategia la escribe el modelo (y el contexto que se le dio).
  const ma = d.maestro && typeof d.maestro === 'object' ? d.maestro : null;
  // v554 · Con el motor, el caso que detectó JS y la estrategia del modelo (sin PLAN de JS).
  const estrategia = ma && ma.motor ? [
    'ESTRATEGIA  (motor)',
    '  caso: ' + (ma.caso || '—'),
    '  estrategia (la escogió el modelo): ' + (ma.estrategia || '(no la escribió)'),
    ...(Array.isArray(ma.contexto) && ma.contexto.length ? ['  contexto que se le dio:', ...ma.contexto.map(x => '    · ' + x)] : []),
  ] : ma ? [
    'ESTRATEGIA  (prompt maestro)',
    '  estrategia (la escogió el modelo): ' + (ma.estrategia || (ma.conCampana ? '— (con campaña: la campaña y el plan)' : '(no la escribió)')),
    ...(Array.isArray(ma.contexto) && ma.contexto.length ? ['  contexto que se le dio:', ...ma.contexto.map(x => '    · ' + x)] : []),
    '  plan:',
    ...String(ma.plan || '—').split('\n').map(x => '    ' + x.replace(/^- /, '')),
  ] : [
    'SORTEO  (lo que rotó esta vez)',
    '  ángulo:   ' + (mAng ? mAng[1].trim()
                   : (/ANGULO|ÁNGULO|apóyate/i.test(prompt) ? '(no reconocido — avisar)' : '(sin ángulo: extensión corta lo omite)')),
    '  palancas: ' + ((d.palancas || []).join(', ') || '—'),
    '  ejemplo:  ' + (mEj ? mEj[1].trim().slice(0, 70) + '…' : '—'),
  ];
  return [
    'CONV·AU · DIAGNÓSTICO DEL MENSAJE',
    String(d.build || '?'),
    'pantalla: ' + (d.pantalla || 'ficha') + '  ·  vía: ' + (d.via || '?') +
      // Quién revisó el texto (v417). Sin el dato —interruptor apagado—
      // la línea queda como antes.
      (d.revision ? '  ·  revisión: ' + d.revision : '') +
      '  ·  modelo: ' + String(d.modelo || '?').replace('gemini-', '').replace('-preview', ''),
    '2ª vuelta: ' + (d.seRepitio ? (d.mejoro ? 'sí, corrigió' : 'sí, SIN éxito') : 'no'),
    // v554 · Qué detectó el motor y por qué, en un renglón (PLAN-MOTOR §3.4).
    ...(ma && ma.motor ? ['caso: ' + (ma.caso || '—')] : []),
    '',
    'CHIPS  (elegido → efectivo)',
    _chipIA('situación', d.etapa, d.etapaEf),
    _chipIA('objetivo', d.objetivo, d.objetivoEf),
    _chipIA('tono', d.tono, d.tonoEf),
    _chipIA('extensión', d.extension, ma ? (ma.extension || d.extension) : d.extensionEf),
    '',
    'DATOS',
    '  checkbox monto: ' + (d.checkboxMonto ? 'sí' : 'no') +
      '  ·  manual leído: ' + (d.montoManual > 0 ? '$' + d.montoManual : '—') +
      '  ·  dias: ' + (d.dias > 0 ? d.dias : '—'),
    '  al modelo: ' + (d.montoAlModelo || '—'),
    '',
    'PROMPT  (el que se mandó)',
    '  HUELLA: ' + huellaIA(prompt) + '   <-- si dos generaciones la comparten, el chip no cambió nada',
    '  ' + prompt.length + ' caracteres · ' + prompt.split('\n').length + ' líneas · ' +
      bloques.length + ' bloques (' + new Set(bloques).size + ' distintos)',
    '  ' + [...new Set(bloques)].join(' '),
    '',
    ...estrategia,
    '',
    'GUARDRAIL',
    '  ' + (d.guardrail || '—'),
    '',
    'MENSAJE QUE SALIÓ',
    String(d.texto || '').trim(),
  ].join('\n');
}

/** "monto $X" / "SIN monto…" del bloque de la ficha (lo mismo que el teléfono). */
export function montoAlModeloIA(incluirMontoEfectivo, montoPropuesto, saldoNum) {
  return !incluirMontoEfectivo ? 'SIN monto (checkbox apagado o situación sin cifra)'
       : (montoPropuesto > 0 ? 'propuesta $' + montoPropuesto
       : (saldoNum > 0 ? 'monto $' + saldoNum
       : 'SIN monto: el saldo calculado da 0 — revisar la ficha del cliente'));
}

const _segunda = (seRepitio, mejoro, corto) =>
  seRepitio ? (mejoro ? ' · corregido' : (corto ? ' · 2ª sin éxito' : ' · 2ª vuelta sin éxito')) : '';

/** La línea de la negociación de la ficha (ia-negociacion.js). */
export function lineaNegociacionIA(d) {
  return `${d.resumen} · ${d.build} · ${d.via}${d.revision}${_segunda(d.seRepitio, d.mejoro, true)} · ${d.panel || ''}checkbox saldo: ${d.checkbox ? '✓' : '✗'} · manual leído: ${d.montoManualNeg > 0 ? '$' + d.montoManualNeg : '—'} · enviado al modelo: ${d.incluirMontoEfectivoNeg ? 'saldo $' + d.saldoNum : 'SIN saldo'}`;
}

/** La línea del número libre (ia-directos.js, generarMensajeDirecto). */
export function lineaLibreIA(d) {
  return `${d.resumen} · ${d.build} · ${d.via}${d.revision}${_segunda(d.seRepitio, d.mejoro, true)} · ${d.panel || ''}manual leído: ${d.montoManual > 0 ? '$' + d.montoManual : '—'} · días: ${d.diasManual > 0 ? d.diasManual : '—'}`
    + (d.maestro && d.maestro.motor && d.maestro.caso ? ` · caso: ${d.maestro.caso}` : '')   // v554 · lo que detectó el motor
    + (d.maestro && d.maestro.estrategia ? ` · estrategia: ${d.maestro.estrategia}` : '');
}

/** La línea de la negociación directa (ia-directos.js, generarNegociacionDirecto). */
export function lineaNegDirIA(d) {
  return `${d.resumen} · ${d.build} · negociación directa${d.revision}${_segunda(d.seRepitio, d.mejoro, true)} · ${String(d.modeloUsado).replace('-preview', '')} · ${d.incluirMonto ? ('monto $' + Math.round(d.montoNum)) : 'SIN cifras'} · historial: ${d.turnos} turno(s)`;
}

/**
 * Lo que no depende del texto: se arma al generar y viaja en el paquete de
 * corrección, para rearmar el diagnóstico si la segunda vuelta va aparte.
 */
export function baseDiagnosticoIA({ tipo, hoja, calc, prompts, build, turnos }) {
  const h = hoja || {};
  const k = calc || {};
  const b = { tipo, build: String(build || '?') };
  // v521 · Con el prompt maestro: la intención, el plan en palabras y la extensión que usó.
  const gm = prompts && prompts.gestor && prompts.gestor.forma === 'maestro' && prompts.gestor.maestro;
  if (gm) b.maestro = { estrategia: String(gm.estrategia || ''), conCampana: !!gm.conCampana, contexto: Array.isArray(gm.contexto) ? gm.contexto.map(String) : [],
                        plan: String(gm.planTexto || ''), extension: String(gm.extension || ''),
                        // v554 · El motor: el caso que detectó (la línea gris lo dice).
                        ...(gm.motor ? { motor: true, caso: String(gm.caso || '') } : {}) };
  if (tipo === 'cobranza') {
    const lin = k.lineasCustom > 0 ? (k.lineasCustom + ' líneas') : null;
    Object.assign(b, {
      etapa: h.etapa, objetivo: h.objetivo, objetivoEf: k._arb && k._arb.objetivoEf,
      tono: h.tono, tonoEf: k._arb && k._arb.presionEf,
      extension: lin || h.extension, extensionEf: lin || (k._arb && k._arb.extensionEf),
      checkboxMonto: h.monto, montoManual: k.montoManual, dias: k.diasEfectivos,
      montoAlModelo: montoAlModeloIA(k.incluirMontoEfectivo, k.montoPropuesto, k.saldoNum),
      prompt: (prompts && prompts.systemPrompt) || '',
      palancas: (prompts && Array.isArray(prompts.palancas)) ? prompts.palancas : [],
    });
  } else if (tipo === 'negociacion') {
    Object.assign(b, { checkbox: h.monto, montoManualNeg: k.montoManualNeg,
                       incluirMontoEfectivoNeg: k.incluirMontoEfectivoNeg, saldoNum: k.saldoNum });
  } else if (tipo === 'libre') {
    Object.assign(b, { montoManual: k.montoManual, diasManual: k.diasManual });
  } else if (tipo === 'negociacionDirecta') {
    Object.assign(b, { incluirMonto: k.incluirMonto, montoNum: k.montoNum, turnos: turnos || 0 });
  }
  return b;
}

/**
 * El diagnóstico de la hoja con el bloque `final` del servidor: el bloque
 * copiable en la ficha, la línea en negociación, número libre y
 * negociación directa, y nada en la respuesta legal (la hoja no enseñaba
 * ninguno). '' si no hay texto que diagnosticar.
 */
export function diagnosticoIA(base, final, modelo) {
  if (!base || !final || final.ok !== true || !final.revision) return '';
  const rev = ' · revisión en servidor';
  const comun = { resumen: final.revision.resumen, build: base.build, via: 'servidor', revision: rev,
                  seRepitio: !!final.seRepitio, mejoro: !!final.mejoro };
  try {
    if (base.tipo === 'cobranza') {
      return armarDiagnosticoIA({
        build: base.build, pantalla: 'ficha', via: 'servidor', revision: 'servidor', modelo,
        seRepitio: !!final.seRepitio, mejoro: !!final.mejoro,
        etapa: base.etapa, etapaEf: base.etapa, objetivo: base.objetivo, objetivoEf: base.objetivoEf,
        tono: base.tono, tonoEf: base.tonoEf, extension: base.extension, extensionEf: base.extensionEf,
        checkboxMonto: base.checkboxMonto, montoManual: base.montoManual, dias: base.dias,
        montoAlModelo: base.montoAlModelo, prompt: base.prompt, palancas: base.palancas,
        guardrail: final.revision.resumen, texto: final.texto, maestro: base.maestro || null,
      });
    }
    if (base.tipo === 'negociacion') return lineaNegociacionIA({ ...comun, ...base, panel: '' });
    if (base.tipo === 'libre') return lineaLibreIA({ ...comun, ...base, panel: '' });
    if (base.tipo === 'negociacionDirecta') return lineaNegDirIA({ ...comun, ...base, modeloUsado: 'servidor' });
  } catch (e) { return ''; }
  return '';
}
