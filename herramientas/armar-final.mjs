#!/usr/bin/env node
/**
 * EL MODO FINAL DE armar-prompt.mjs (v417)
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * La migración a Kotlin decidió que los mensajes con IA se arman en el
 * servidor (paso 5 de MIGRACION.md). armar-prompt.mjs ya armaba los
 * prompts; faltaba lo que el teléfono hacía DESPUÉS de Gemini: leer la
 * respuesta, pasarla por ia-guardrail.js y, si había un fallo crítico,
 * pedir la segunda vuelta. Eso ahora corre en el servidor con `final: true`.
 *
 * Mover eso tiene tres formas de salir mal, y ninguna se ve a simple
 * vista porque las tres producen un mensaje plausible:
 *
 *   1. Romper a los APK instalados. Llaman SIN `final` y tienen que
 *      recibir exactamente lo que recibían. Un campo de más o de menos en
 *      la respuesta y la línea de diagnóstico, las palancas o la segunda
 *      vuelta del teléfono empiezan a leer otra cosa.
 *   2. Revisar con OTRAS reglas. Cada pantalla le pasa al guardrail
 *      opciones distintas (contexto, cifras autorizadas, líneas, recado…).
 *      Revisar Directos con las opciones de la ficha reprueba mensajes que
 *      el teléfono deja pasar, y al revés — y cada reprobación de más es
 *      una segunda llamada pagada; cada una de menos, un mensaje con una
 *      cifra inventada que sale al cliente.
 *   3. Pasarse de los 10 s de Netlify. Dos llamadas a Gemini en una
 *      invocación pueden sumar más que eso, y entonces al cliente no le
 *      llega nada: ni la primera.
 *
 * QUÉ COMPRUEBA — con Gemini SIMULADO, sin red y sin gastar cuota
 * ---------------------------------------------------------------
 *   A · Sin `final`, la respuesta es la de ANTES, byte por byte. Se saca
 *       de git la versión anterior de armar-prompt.mjs (la más reciente
 *       SIN modo final: antes del commit es HEAD; después, la previa) y
 *       se corren las dos con las mismas peticiones y las mismas
 *       respuestas enlatadas, cada una en su propio proceso, con el azar
 *       sembrado y el reloj congelado (los prompts sortean y dicen la
 *       hora). Se comparan estado, encabezados y cuerpo.
 *   B · Con `final`, el texto sale revisado IGUAL que lo revisaría el
 *       teléfono. Para cada pantalla se parte de su estado (lo que el
 *       gestor tecleó), se arma el cuerpo como lo arma el teléfono y, por
 *       otro lado, las opciones del guardrail como las arma el teléfono
 *       —transcritas de su código, línea por línea—. Luego se llama a las
 *       funciones REALES (revisarYCorregirIA, leerRespuestaIA) con esas
 *       opciones y se compara con lo que devolvió el servidor: texto,
 *       diagnóstico completo, seRepitio/mejoro, y la segunda vuelta que
 *       pidió (prompt + bloque de corrección, turnos, parámetros, modelo).
 *   C · El recorte por tiempo: si la primera vuelta tardó mucho, o si la
 *       segunda no cabe, la función contesta A TIEMPO con la primera y un
 *       paquete; la segunda petición con ese paquete da el mismo texto que
 *       el teléfono. Estos casos esperan de verdad (4 y 8,5 s) y corren en
 *       paralelo.
 *   D · Las anclas: lo que el servidor copia del teléfono (las opciones de
 *       cada revisarYCorregirIA, la lectura de segundaVueltaIA, la del
 *       Centro de envío y los campos que el teléfono manda) sigue diciendo
 *       lo mismo en www/. Si alguien cambia una pantalla, esto falla y
 *       dice dónde: la receta del servidor (recetaDelTelefono) y las
 *       transcripciones de B tienen que cambiar con ella. Lleva su prueba
 *       negativa: una ancla alterada TIENE que fallar.
 *
 *     node herramientas/armar-final.mjs .
 *     node herramientas/armar-final.mjs . --contra <commit>   (A contra ese commit)
 *     node herramientas/armar-final.mjs . --sin-historia      (sin A; así corre en el CI)
 *
 * A ES LA PRUEBA DE LA MIGRACIÓN, NO UNA INVARIANTE. Compara contra la
 * versión anterior al modo final, y necesita la historia de git: el CI
 * clona sin historia, así que allí corre con --sin-historia y lo DICE en
 * la salida. Y el día que un armador cambie a propósito, A dejará de dar
 * idéntico contra esa versión vieja: se corre con --contra <commit de
 * antes del cambio>. B, C y D sí son invariantes y corren siempre.
 */
// v423: se compara el modo final contra el teléfono, que arma el prompt de
// siempre; los hijos heredan esto. El prompt del gestor tiene su propia
// prueba (prompt-gestor-prueba.mjs).
process.env.CONVAU_PROMPT_V3 = 'apagado';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AsyncLocalStorage } from 'node:async_hooks';

const ESTE = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(ESTE), '..');
const deRaiz = p => pathToFileURL(join(RAIZ, p)).href;
process.env.GEMINI_API_KEY = 'clave-de-prueba';

const N = await import(deRaiz('www/ia-nucleo.js'));
const G = await import(deRaiz('www/ia-guardrail.js'));
const ND = await import(deRaiz('www/ia-nucleo-dir.js'));
const NL = await import(deRaiz('www/ia-nucleo-legal.js'));

// ═════════════════════════════════════════════════════════════════════
// LO QUE COMPARTEN TODAS LAS SECCIONES
// ═════════════════════════════════════════════════════════════════════

const CLIENTE = {
  nombre: 'ARACELI MARTINEZ SOLIS', numCliente: '01-01-07604-44859523',
  cuotaSemanal: 304, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
  diaPago: 'Sábado', domicilio: 'C. 5 DE MAYO 214', zona: 'Centro',
};
const GESTOR = { nombreGestor: 'Angel Ubaldo', telControlaMx: '8341112222', telGestor: '8343334444' };

// ── Respuestas enlatadas de Gemini ─────────────────────────────────
const R = t => ({ candidates: [{ content: { parts: [{ text: t }], role: 'model' }, finishReason: 'STOP' }] });
// Con un pedazo de pensamiento delante y el texto entre comillas: las dos
// cosas que las lecturas del teléfono tienen que quitar.
const conPensamiento = t => ({ candidates: [{ content: { parts: [
  { thought: true, text: 'Reviso el registro de usted y la petición…' }, { text: '"' + t + '"' },
], role: 'model' }, finishReason: 'STOP' }] });
const porTokens = t => ({ candidates: [{ content: { parts: [{ text: t }], role: 'model' }, finishReason: 'MAX_TOKENS' }] });
const VACIA = { candidates: [{ content: { parts: [] }, finishReason: 'MAX_TOKENS' }] };
const ERROR_429 = { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).', status: 'RESOURCE_EXHAUSTED' } };

// Textos por pantalla. `rechazada` lleva un crítico (tuteo, o revelar el
// asunto en un recado); `peor` lleva DOS; `limpia` y `corregida` ninguno.
// B comprueba que de verdad sea así con las opciones del teléfono: si un
// cambio del guardrail los moviera, el caso dejaría de probar lo que dice.
const FIRMA = '\nControla Mx | Gestor asignado';
const T = {
  ficha: {
    limpia: 'Buenas tardes, señora Araceli. Hoy paso por su domicilio para recibir su abono; el pago requerido es de $1,500. ¿A qué hora le queda mejor que pase?',
    rechazada: 'Hola Araceli, ¿puedes tener listo tu abono de $1,500 hoy? Paso por tu casa en la tarde.' + FIRMA,
    corregida: 'Buenas tardes, señora Araceli. Hoy paso por su domicilio para recibir su abono de $1,500. ¿Me confirma a qué hora la encuentro?',
    peor: 'Espero que se encuentre bien, Araceli. ¿Puedes tener listo tu abono hoy?',
  },
  recado: {
    rechazada: 'Buenas tardes, Lupita. Le escribo porque la señora Araceli tiene un pago atrasado con nosotros. ¿Le puede pedir que me marque al 8343334444?',
    corregida: 'Buenas tardes, Lupita. Le escribe Angel Ubaldo; busco a la señora Araceli Martínez por un asunto personal de ella. ¿Me haría favor de decirle que me marque al 8343334444?',
  },
  oferta: {
    limpia: 'Buenas tardes, señora Araceli.\nHoy tengo autorizada una liquidación de $3,320 en lugar de $5,100, vigente solo por hoy.\nSi le interesa, paso por su domicilio a recibir su pago.\n¿A qué hora la encuentro?',
  },
  libre: {
    rechazada: 'Qué tal Juan, te escribo porque tienes un atraso de $850 en tu cuenta. ¿Me dices cuándo pasas?',
    corregida: 'Buenas tardes, don Juan. Hoy paso por su domicilio para recibir el abono de $850 que tiene pendiente. ¿A qué hora lo encuentro?',
  },
  // Solo reprueba con el contexto de Directos: «resolver esto juntos» es
  // fórmula prohibida allí y no en la ficha. Si el servidor revisara
  // Directos con el contexto de la ficha, este caso lo delataría.
  libreFormula: {
    rechazada: 'Buenas tardes, don Juan. Quiero resolver esto juntos: hoy paso por su domicilio a recibir el abono de $850. ¿A qué hora lo encuentro?',
  },
  libreRecado: {
    rechazada: 'Buenas tardes. Busco a Juan Pérez por un adeudo que tiene pendiente. ¿Le puede decir que me marque?',
    corregida: 'Buenas tardes. Le escribe Angel Ubaldo; busco a Juan Pérez por un asunto personal de él. ¿Me haría favor de decirle que me marque al 8343334444?',
  },
  negociacion: {
    rechazada: 'Mira Araceli, te entiendo, pero tu saldo es de $2,300. ¿Cuánto puedes dar hoy?' + FIRMA,
    // $2,500 es el «monto manual» de la ficha: el teléfono lo autoriza y
    // hasta la v416 no viajaba al servidor (ver revision.montoManualFicha).
    corregida: 'Entiendo que le pagan hasta el viernes, señora Araceli. Con $2,500 de hoy yo gestiono que lo demás quede para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
  },
  // Solo reprueban en negociación: ahí nombrar al banco delata al bot y
  // «no dude en contactarme» es fórmula prohibida. En la ficha pasan.
  negociacionBanco: {
    rechazada: 'Entiendo que le pagan hasta el viernes, señora Araceli. En Banco Azteca le podemos dejar lo demás para el viernes. ¿Con qué cantidad podría apoyarse hoy?',
  },
  negDirectaFormula: {
    rechazada: 'Entiendo que esta semana está difícil, don Juan. Si hoy puede adelantar una parte de los $900, no dude en contactarme. ¿Con cuánto podría apoyarse hoy?',
  },
  negDirecta: {
    rechazada: 'Oye Juan, entiendo, pero necesitas pagar los $900 hoy. ¿Qué dices?',
    corregida: 'Entiendo que esta semana está difícil, don Juan. Si hoy puede adelantar una parte de los $900, yo lo gestiono para que el resto quede la otra semana. ¿Con cuánto podría apoyarse hoy?',
  },
  legal: {
    rechazada: 'Si no pagas te vamos a embargar la casa, así que tú decides. ¿Quedó claro?',
    corregida: 'Entiendo su molestia. Su contrato establece el pago semanal pactado y el saldo se calcula conforme a lo firmado. Si considera que hay un error, puede presentar su aclaración por escrito en la sucursal. ¿Desea que le indique el procedimiento?',
  },
  // Con el contexto legal «Atentamente» no es fórmula prohibida (y la
  // firma no se recorta); con cualquier otro, sí.
  legalAtentamente: {
    limpia: 'Entiendo su molestia. Su contrato establece el pago semanal pactado y el saldo se calcula conforme a lo firmado. Si considera que hay un error, puede presentar su aclaración por escrito en la sucursal. ¿Desea que le indique el procedimiento?\nAtentamente',
  },
  // En 'seguimiento' la etapa no lleva monto: el mismo texto con $304 que
  // en 'visita' pasa, aquí reprueba.
  smsSeguimiento: {
    rechazada: 'Buenas tardes, señora Araceli. ¿Pudo hacer su abono semanal de $304? ¿Me confirma?',
    corregida: 'Buenas tardes, señora Araceli. ¿Pudo hacer su abono de esta semana? ¿Me confirma?',
  },
  sms: {
    limpia: 'Buenas tardes, señora Araceli. Hoy paso a recibir su abono semanal de $304. ¿A qué hora le queda mejor?',
    rechazada: 'Hola Araceli, ¿puedes tener tu abono de $304 hoy?' + FIRMA,
    corregida: 'Buenas tardes, señora Araceli. Hoy paso a recibir su abono semanal de $304. ¿Me confirma a qué hora la encuentro?',
    peor: 'Espero que se encuentre bien, Araceli. ¿Puedes tener tu abono de $304 hoy?',
    cortado: 'Buenas tardes, señora Araceli. Hoy paso a recibir su abono semanal de $304 y quería',
  },
};

// ═════════════════════════════════════════════════════════════════════
// EL TELÉFONO, TRANSCRITO
// ═════════════════════════════════════════════════════════════════════
// Cada función parte del ESTADO de una pantalla y devuelve dos cosas que
// el teléfono calcula por separado: el cuerpo que manda al servidor y las
// opciones que le pasa al guardrail. Se transcriben del código del
// teléfono, con sus nombres de variable, para que el servidor —que solo
// ve el cuerpo— tenga que llegar a las mismas opciones por su cuenta.
// La sección D ancla estas transcripciones al código de www/.

const firmaDe = e => [e.telControlaMx, e.telGestor].filter(Boolean).join(' - ');

// ia-mensajes.js · generarMensajeIA (la ficha del cliente)
function telFicha(e) {
  const c = e.cliente;
  const _arb = N.resolverSituacionV2({ etapa: e.etapa, objetivo: e.objetivo, presion: e.tono, extension: e.extension });
  const cuotaNum = Math.round(c.cuotaSemanal || 0);
  const montoManual = e.montoManual || 0, atrasoManual = e.atrasoManual || 0, sugeridoManual = e.sugeridoManual || 0;
  const saldoNum = montoManual > 0 ? montoManual : N.calcularSaldoConvenioIA(c);
  const montoPropuesto = (e.cifra === 'sugerido' && sugeridoManual > 0 && N.propuestaPermitidaIA(e.etapa)) ? sugeridoManual : 0;
  const incluirMontoEfectivo = e.incluirMonto && N.cifraPermitidaIA(e.etapa);
  const diasEfectivos = (e.etapa !== 'seguimiento' && !_arb.sit.sinDias && atrasoManual > 0) ? atrasoManual : 0;
  const firmaTelLinea = firmaDe(e);
  const _acuerdo = incluirMontoEfectivo ? (e.acuerdo || null) : null;
  const _esRecado = e.relacion === 'referencia';
  const _refContexto = _esRecado ? (e.notaRecado || '') : '';
  const lineasCustom = e.lineas || 0;
  const _iaOferta = e.oferta || '';
  const telefono = e.telefono;
  const cuerpo = {
    cliente: c,
    opciones: {
      etapa: e.etapa, objetivo: _arb.objetivoEf, tono: _arb.presionEf,
      solucion: e.solucion || 'auto', extension: _arb.extensionEf,
      relacion: e.relacion, sinCuenta: !String(c.numCliente || '').trim(),
      nombreRef: e.nombreRef || '', notaRecado: _refContexto,
      lineas: (lineasCustom > 0 ? lineasCustom : 0),
      incluirMonto: incluirMontoEfectivo, montoManual, atraso: diasEfectivos, montoPropuesto,
      perfil: e.perfil || null, contexto: e.contexto || '', oferta: _iaOferta,
      acuerdo: _acuerdo || null,
      telefono, nombreGestor: e.nombreGestor, firmaTel: firmaTelLinea, horaLimite: '',
    },
    memoria: { noRepetir: '', variedad: '', misMensajes: '', palancasGastadas: [] },
  };
  const _cifrasRecado = G.cifrasAutorizadasIA(firmaTelLinea, telefono);
  const opcionesTel = {
    contexto: 'mensajes', relacion: e.relacion, situacion: e.etapa,
    permitirCifras: _esRecado ? _cifrasRecado.length > 0 : (incluirMontoEfectivo || !!String(_iaOferta || '').trim()),
    notaOferta: _esRecado ? '' : _iaOferta, lineasEsperadas: (lineasCustom && lineasCustom > 0) ? lineasCustom : 0,
    cifrasEsperadas: _esRecado ? _cifrasRecado : G.cifrasAutorizadasIA(saldoNum, cuotaNum, montoManual, diasEfectivos, c && c.numCliente,
      montoPropuesto, _acuerdo && _acuerdo.monto, c && c.pagosRealizados, c && c.numeroPagos, _iaOferta),
  };
  return { cuerpo, opcionesTel, tipoGen: 'cobranza', rolUsuario: false, correccionEn: 'sistema', lectura: 'normal' };
}

// ia-directos.js · generarMensajeDirecto (número libre, panel v2)
function telLibre(e) {
  const nombre = e.nombre, telefono = e.telefono, detalle = e.detalle || '';
  const lineasCustom = e.lineas || 0;
  const firmaTelLinea = firmaDe(e);
  const montoManual = e.montoManual || 0, diasManual = e.diasManual || 0;
  const diasEfectivos = (e.escena !== 'seguimiento' && diasManual > 0) ? diasManual : 0;
  const _esRecadoVar = e.relacion === 'referencia';
  const _cuentaD = String(e.cuenta || '').trim();
  const _ofertaD = String(e.oferta || '').trim();
  const cuerpo = {
    tipo: 'cobranza',
    cliente: { nombre, numCliente: (e.cuenta || '').trim() },
    opciones: {
      variante: 'libre', nombre, nombreGestor: e.nombreGestor, firmaTel: firmaTelLinea, telefono,
      etapa: e.escena, objetivo: e.resultado, tono: e.presion, relacion: e.relacion,
      solucion: e.solucion || 'auto', extension: e.extension,
      lineas: (lineasCustom > 0 ? lineasCustom : 0),
      contexto: detalle, incluirMonto: montoManual > 0,
      notaRecado: _esRecadoVar ? detalle : '', oferta: _ofertaD,
      montoManual, atraso: diasEfectivos, sinCuenta: !String(e.cuenta || '').trim(),
    },
    memoria: { noRepetir: '', variedad: '', misMensajes: '', palancasGastadas: [] },
  };
  const _esRecadoD = e.relacion === 'referencia';
  const _cifrasRecadoD = G.cifrasAutorizadasIA(firmaTelLinea, telefono);
  const opcionesTel = {
    contexto: 'directos', relacion: e.relacion,
    permitirCifras: _esRecadoD ? _cifrasRecadoD.length > 0 : (montoManual > 0 || !!_ofertaD),
    notaOferta: _esRecadoD ? '' : _ofertaD,
    cifrasEsperadas: _esRecadoD ? _cifrasRecadoD : G.cifrasAutorizadasIA(montoManual, diasEfectivos, _cuentaD, _ofertaD),
  };
  return { cuerpo, opcionesTel, tipoGen: 'cobranza', rolUsuario: true, correccionEn: 'sistema', lectura: 'normal' };
}

// ia-negociacion.js · generarMensajeNegociacionIA (panel v2: el único que
// va al servidor)
const _v2Dig = v => { const n = parseInt(String(v || '').replace(/[^\d]/g, ''), 10); return (isFinite(n) && n > 0) ? n : 0; };
function telNegociacion(e) {
  const c = e.cliente;
  const cuotaNum = Math.round(c.cuotaSemanal || 0);
  const montoManualNeg = e.montoManualFicha || 0;
  let saldoNum, incluirMontoEfectivoNeg;
  const esRuta = c.tipo === 'ruta';
  if (e.fuente === 'app' && !esRuta) { saldoNum = N.calcularSaldoConvenioIA(c); incluirMontoEfectivoNeg = saldoNum > 0; }
  else if (e.fuente === 'pax') { saldoNum = _v2Dig(e.monto); incluirMontoEfectivoNeg = saldoNum > 0; }
  else { saldoNum = 0; incluirMontoEfectivoNeg = false; }
  const cuerpo = {
    tipo: 'negociacion', cliente: c,
    opciones: {
      respuesta: e.respuesta, detalle: (e.detalle || '').trim(),
      margen: e.margen, ofertaPax: e.ofertaPax, extension: e.extension,
      incluirMonto: incluirMontoEfectivoNeg, montoManual: saldoNum, perfil: e.perfil || null,
    },
    memoria: { noRepetir: '', variedad: '' },
  };
  const opcionesTel = {
    contexto: 'negociacion', permitirCifras: incluirMontoEfectivoNeg,
    cifrasEsperadas: G.cifrasAutorizadasIA(saldoNum, cuotaNum, montoManualNeg, e.ofertaPax,
      c && c.numCliente, c && c.pagosRealizados, c && c.numeroPagos),
  };
  return { cuerpo, opcionesTel, revision: { montoManualFicha: montoManualNeg },
           tipoGen: 'negociacion', rolUsuario: false, correccionEn: 'sistema', lectura: 'normal' };
}

// ia-directos.js · generarNegociacionDirecto
function telNegDirecta(e) {
  const montoNum = e.monto || 0;
  const incluirMonto = e.casillaMonto && montoNum > 0;
  const cuerpo = {
    tipo: 'negociacionDirecta', cliente: {},
    opciones: { nombre: e.nombre, dijo: e.dijo, extension: e.extension, incluirMonto, monto: montoNum },
    memoria: { noRepetir: '', variedad: '', historial: '' },
  };
  const opcionesTel = { contexto: 'negociacion', permitirCifras: incluirMonto };
  // La segunda vuelta del teléfono va con SU userPrompt y SU systemPrompt,
  // no con los del servidor. El userPrompt no sortea nada: se reconstruye
  // igual que él para comprobar que coincide con el del servidor. El de
  // sistema sí sortea (esqueleto y estilos), así que el del teléfono es
  // OTRO prompt que el que escribió el texto; el servidor corrige con el
  // que lo escribió, como las otras cinco pantallas, y eso es lo único que
  // aquí se puede comprobar.
  const userPromptTel = ND.construirBloqueDatosNegDir(e.nombre, montoNum, incluirMonto);
  return { cuerpo, opcionesTel, userPromptTel, tipoGen: 'negociacionDirecta', rolUsuario: false, correccionEn: 'sistema', lectura: 'normal' };
}

// ia-legal.js · generarRespuestaLegal
function telLegal(e) {
  const tonoObj = N.TONOS_IA.find(t => t.v === e.tono) || N.TONOS_IA[0];
  const lineasCustom = e.lineas || 0;
  let extensionInstr;
  if (lineasCustom && lineasCustom > 0) {
    extensionInstr = `El mensaje debe tener exactamente ${lineasCustom} línea${lineasCustom === 1 ? '' : 's'} (ni más ni menos).`;
  } else {
    const extObj = N.EXTENSIONES_IA.find(x => x.v === e.extension);
    extensionInstr = `El mensaje debe tener ${extObj ? extObj.instr : '4 a 6 líneas'}.`;
  }
  const firmaTelLinea = firmaDe(e);
  const mensajeCliente = e.mensajeCliente;
  const prompt = NL.construirPromptLegal({ mensajeCliente, tonoInstr: tonoObj.instr, extensionInstr, firmaTelLinea });
  const cuerpo = { tipo: 'legal', cliente: {}, opciones: { mensajeCliente, tonoInstr: tonoObj.instr, extensionInstr, firmaTelLinea } };
  const opcionesTel = { contexto: 'legal', permitirCifras: true };
  return { cuerpo, opcionesTel, userPromptTel: prompt, tipoGen: 'legal', rolUsuario: false, correccionEn: 'usuario', lectura: 'normal' };
}

// centro-envio.js · _smsGenerarUnoIA (la tanda)
function telSms(e) {
  const c = e.cliente;
  const etapaObj = N.ETAPAS_IA.find(x => x.v === e.etapa) || N.ETAPAS_IA[0];
  const cuotaNum = Math.round(c.cuotaSemanal || 0);
  const saldoNum = N.calcularSaldoConvenioIA(c);
  const incluirMonto = etapaObj.montoDefault;
  const cuerpo = { tipo: 'sms', cliente: c, opciones: { etapa: e.etapa, tono: e.tono, extension: e.extension,
                                                        nombreGestor: e.nombreGestor, firmaTel: firmaDe(e) } };
  const opcionesTel = { contexto: 'mensajes', permitirCifras: incluirMonto,
    cifrasEsperadas: G.cifrasAutorizadasIA(saldoNum, cuotaNum, c && c.numCliente, c && c.pagosRealizados, c && c.numeroPagos) };
  return { cuerpo, opcionesTel, tipoGen: 'sms', rolUsuario: false, correccionEn: 'sistema', lectura: 'sms' };
}

// Lo que cada pantalla hace con el JSON de la PRIMERA vuelta.
function telLeerPrimera(lectura, data) {
  if (data.error) return { error: data.error.message || 'Error de la API.' };
  if (lectura === 'sms') {                                   // centro-envio.js
    let texto = (data.candidates?.[0]?.content?.parts || []).filter(pt => !pt.thought && pt.text).map(pt => pt.text).join('').trim();
    texto = texto.replace(/^["'“]|["'”]$/g, '').trim();
    if (!texto) return { error: 'Respuesta vacía.' };
    const cortado = data.candidates?.[0]?.finishReason === 'MAX_TOKENS';
    if (cortado) texto = '⚠️ [CORTADO — revisar antes de enviar] ' + texto;
    return { texto, cortado };
  }
  const _r = N.leerRespuestaIA(data);                        // las otras cinco
  if (!_r.texto) return { error: _r.motivo };
  return { texto: _r.texto, cortado: _r.cortado };
}
// Lo que segundaVueltaIA (ia-shared.js) hace con el JSON de la SEGUNDA.
function telLeerSegunda(json) {
  try {
    if (json.error) return null;
    const t = (json.candidates?.[0]?.content?.parts || []).filter(p => !p.thought && p.text).map(p => p.text).join('').trim();
    return t ? t.replace(/^["'“]|["'”]$/g, '').trim() : null;
  } catch (e) { return null; }
}

// ── Los estados de pantalla que se prueban ─────────────────────────
const ESTADOS = {
  ficha: () => telFicha({ ...GESTOR, cliente: CLIENTE, etapa: 'visita', objetivo: 'hoy', tono: 'media', extension: 'corto',
    relacion: 'deudor', incluirMonto: true, montoManual: 1500, atrasoManual: 12, cifra: 'requerido',
    telefono: '8341600611', perfil: 'regular',
    acuerdo: { fechaTxt: 'jueves 24 de septiembre', montoTxt: '$500', monto: 500 } }),
  recado: () => telFicha({ ...GESTOR, cliente: CLIENTE, etapa: 'visita', objetivo: 'hoy', tono: 'suave', extension: 'corto',
    relacion: 'referencia', nombreRef: 'Lupita', notaRecado: 'es su hermana, vive en la misma calle',
    incluirMonto: true, montoManual: 1500, atrasoManual: 12, telefono: '8341600611', perfil: 'regular' }),
  oferta: () => telFicha({ ...GESTOR, cliente: CLIENTE, etapa: 'visita', objetivo: 'hoy', tono: 'media', extension: 'normal',
    relacion: 'deudor', incluirMonto: true, montoManual: 0, atrasoManual: 20, cifra: 'sugerido', sugeridoManual: 700,
    lineas: 4, oferta: 'Liq 5100 desc 3320 vig hoy', telefono: '8341600611', perfil: 'batallozo' }),
  libre: () => telLibre({ ...GESTOR, nombre: 'JUAN PEREZ LOPEZ', telefono: '8341234567', cuenta: '0139-02720-4774',
    escena: 'visita', resultado: 'hoy', presion: 'media', extension: 'corto', relacion: 'deudor',
    montoManual: 850, diasManual: 9 }),
  libreRecado: () => telLibre({ ...GESTOR, nombre: 'JUAN PEREZ LOPEZ', telefono: '8341234567', cuenta: '',
    escena: 'visita', resultado: 'hoy', presion: 'suave', extension: 'corto', relacion: 'referencia',
    detalle: 'es su vecino de enfrente', montoManual: 850, diasManual: 9 }),
  negociacion: () => telNegociacion({ cliente: CLIENTE, respuesta: 'nodinero', detalle: 'me pagan hasta el viernes',
    margen: 'pax', ofertaPax: '1800', extension: 'normal', fuente: 'pax', monto: '2,300',
    montoManualFicha: 2500, perfil: 'regular' }),
  negDirecta: () => telNegDirecta({ nombre: 'JUAN PEREZ LOPEZ', dijo: 'ahorita no tengo, le pago la otra semana',
    extension: 'corto', casillaMonto: true, monto: 900 }),
  legal: () => telLegal({ ...GESTOR, tono: 'formal', extension: 'normal',
    mensajeCliente: 'Ya les dije que no voy a pagar, eso es un robo y los voy a demandar.' }),
  sms: () => telSms({ ...GESTOR, cliente: CLIENTE, etapa: 'visita', tono: 'formal', extension: 'corto' }),
  smsSeguimiento: () => telSms({ ...GESTOR, cliente: CLIENTE, etapa: 'seguimiento', tono: 'cercano', extension: 'corto' }),
};
// Los casos que dependen del contexto usan la misma pantalla que su hermano.
ESTADOS.libreFormula = ESTADOS.libre;
ESTADOS.negociacionBanco = ESTADOS.negociacion;
ESTADOS.negDirectaFormula = ESTADOS.negDirecta;
ESTADOS.legalAtentamente = ESTADOS.legal;
// Los dos que el modo final rechaza: ninguna pantalla los manda.
const CUERPO_DIRECTO = { tipo: 'directo', cliente: {}, opciones: { nombre: 'JUAN PEREZ LOPEZ', nombreGestor: 'Angel Ubaldo',
  escena: 'puerta', resultado: 'pago', tono: 'media', extension: 'corto', monto: 850, dias: 9 }, memoria: {} };
const CUERPO_V2 = { tipo: 'cobranza', cliente: CLIENTE, opciones: { variante: 'v2', etapa: 'visita', objetivo: 'hoy',
  tono: 'media', extension: 'corto', incluirMonto: true, atraso: 12, nombreGestor: 'Angel Ubaldo' }, memoria: {} };

const evento = cuerpo => ({ httpMethod: 'POST', body: JSON.stringify(cuerpo) });
const errorDeAborto = () => Object.assign(new Error('This operation was aborted'), { name: 'AbortError' });

// ═════════════════════════════════════════════════════════════════════
// A · EL HIJO: corre UNA versión del handler sobre todas las peticiones
// ═════════════════════════════════════════════════════════════════════
// Cada versión corre en su propio proceso: ia-nucleo.js guarda memoria
// corta entre llamadas (_ultimoIntercambioIA), así que en un mismo
// proceso la segunda versión vería el rastro de la primera. En procesos
// separados, con la misma secuencia de peticiones y el mismo azar, las
// dos parten del mismo estado.

function casosA() {
  const casos = [];
  const cuerpos = Object.fromEntries(Object.entries(ESTADOS).map(([k, f]) => [k, f().cuerpo]));
  cuerpos.directo = CUERPO_DIRECTO;
  cuerpos.v2 = CUERPO_V2;
  const GEM = { limpia: conPensamiento(T.ficha.limpia), rechazada: R(T.ficha.rechazada), error429: ERROR_429, vacia: VACIA };
  for (const [k, cuerpo] of Object.entries(cuerpos)) {
    for (const [g, json] of Object.entries(GEM)) casos.push({ nombre: k + ' · ' + g, evento: evento(cuerpo), gemini: { json } });
  }
  const ficha = cuerpos.ficha;
  const mas = [
    // Campos nuevos SIN final: el servidor viejo los ignora, el nuevo también.
    ['ficha · trae revision y correccion pero no final', { ...ficha, revision: { montoManualFicha: 2500 }, correccion: { v: 1, receta: 'ficha' } }],
    ['negociación · trae revision pero no final', { ...cuerpos.negociacion, revision: { montoManualFicha: 2500 } }],
    ["ficha · final: 'si' (solo cuenta true)", { ...ficha, final: 'si' }],
    ['ficha · final: 1 (solo cuenta true)', { ...ficha, final: 1 }],
    ['ficha · modelo pedido', { ...ficha, modelo: 'gemini-otro-modelo' }],
    ['tipo desconocido', { ...ficha, tipo: 'nuevo' }],
  ];
  for (const [n, c] of mas) casos.push({ nombre: n, evento: evento(c), gemini: { json: R(T.ficha.limpia) } });
  casos.push({ nombre: 'ficha · Gemini no contesta (aborto del reloj)', evento: evento(ficha), gemini: { aborto: true } });
  casos.push({ nombre: 'legal · Gemini no contesta (aborto del reloj)', evento: evento(cuerpos.legal), gemini: { aborto: true } });
  casos.push({ nombre: 'ficha · falla la red', evento: evento(ficha), gemini: { red: true } });
  casos.push({ nombre: 'ficha · sin GEMINI_API_KEY', evento: evento(ficha), gemini: {}, sinLlave: true });
  // Lo que se contesta sin llegar a Gemini (y con `final` puesto: aquí
  // manda lo de siempre).
  const sinGemini = [
    ['ficha · solo_prompt', evento({ ...ficha, solo_prompt: true })],
    ['ficha · solo_prompt con final', evento({ ...ficha, solo_prompt: true, final: true })],
    ['escaneo pax', evento({ tipo: 'escaneo', cual: 'pax', cliente: {} })],
    ['escaneo pax con final', evento({ tipo: 'escaneo', cual: 'pax', cliente: {}, final: true })],
    ['escaneo desconocido', evento({ tipo: 'escaneo', cual: 'otro', cliente: {} })],
    ['escaneo sin cliente', evento({ tipo: 'escaneo', cual: 'pax' })],
    ['sin cliente', evento({ opciones: {} })],
    ['cliente que no es objeto', evento({ cliente: 'ARACELI' })],
    ['correccion sin final (cae en "falta el cliente")', evento({ correccion: { v: 1 } })],
    ['cuerpo vacío', { httpMethod: 'POST', body: '' }],
    ['JSON inválido', { httpMethod: 'POST', body: '{no es json' }],
    ['OPTIONS', { httpMethod: 'OPTIONS', body: '' }],
    ['GET', { httpMethod: 'GET' }],
  ];
  for (const [n, ev] of sinGemini) casos.push({ nombre: n, evento: ev, gemini: {} });
  return casos;
}

function sembrado(n) {                                     // mulberry32
  let a = n >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function hijo(urlHandler) {
  // El reloj congelado: bloqueHoyIA escribe la hora en el prompt, y entre
  // un proceso y otro puede cambiar el minuto.
  const FIJO = Date.UTC(2026, 8, 29, 18, 30, 0);
  const DateReal = Date;
  globalThis.Date = class extends DateReal {
    constructor(...a) { if (a.length) super(...a); else super(FIJO); }
    static now() { return FIJO; }
  };
  Math.random = sembrado(417);            // por si algo del armado de los cuerpos sortea
  const casos = casosA();                 // antes del handler: mismo orden en los dos hijos
  const { handler } = await import(urlHandler);
  const salida = [];
  let i = 0;
  for (const caso of casos) {
    i++;
    Math.random = sembrado(4170 + i);
    globalThis.fetch = () => {
      const g = caso.gemini;
      if (g.aborto) return Promise.reject(errorDeAborto());
      if (g.red) return Promise.reject(new TypeError('fetch failed'));
      if (!g.json) return Promise.reject(new Error('este caso no debía llegar a Gemini'));
      return Promise.resolve({ status: g.json.error ? 429 : 200, json: async () => g.json });
    };
    if (caso.sinLlave) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = 'clave-de-prueba';
    let r;
    try { r = await handler(caso.evento); } catch (e) { r = { lanzo: String((e && e.message) || e) }; }
    salida.push({ nombre: caso.nombre, r });
  }
  // Se espera a que la tubería se vacíe: con process.exit justo después
  // de un write grande, el padre recibía el JSON cortado.
  await new Promise(listo => process.stdout.write(JSON.stringify(salida), listo));
}

if (process.argv[2] === '--hijo') {
  await hijo(process.argv[3]);
  process.exit(0);
}

// ═════════════════════════════════════════════════════════════════════
// EL PADRE
// ═════════════════════════════════════════════════════════════════════

const hechos = [];
const fallos = [];
const cuenta = { A: [0, 0], B: [0, 0], C: [0, 0], D: [0, 0] };
function comprueba(sec, que, ok, detalle) {
  cuenta[sec][0]++;
  if (!ok) cuenta[sec][1]++;
  (ok ? hechos : fallos).push({ sec, linea: (ok ? '  ✓ ' : '  ✗ ') + que + (!ok && detalle ? '\n        ' + detalle : '') });
}
// Igualdad sin depender del orden de las llaves.
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);
const igual = (a, b) => canon(a) === canon(b);

// ── A · lanzar los dos hijos ya, en paralelo con B, C y D ───────────
function argValor(nombre) {
  const i = process.argv.indexOf(nombre);
  return i > 0 ? process.argv[i + 1] : null;
}
function fuenteAnterior() {
  const ruta = 'netlify/functions/armar-prompt.mjs';
  const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 });
  const contra = argValor('--contra');
  if (contra) return { ref: contra, src: git('show', contra + ':' + ruta) };
  // HEAD primero (antes del commit del modo final ES la versión anterior);
  // si HEAD ya lo trae, la más reciente que no.
  const refs = ['HEAD', ...git('log', '--format=%H', 'HEAD', '--', ruta).split('\n').filter(Boolean)];
  for (const ref of refs) {
    const src = git('show', ref + ':' + ruta);
    if (!/responderFinal\(/.test(src)) return { ref, src };
  }
  throw new Error('ninguna versión de ' + ruta + ' en git sin modo final');
}
function correrHijo(urlHandler) {
  return new Promise(resuelve => {
    const p = spawn(process.execPath, [ESTE, '--hijo', urlHandler], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    // Texto decodificado por el flujo, no trozo por trozo: una «é» partida
    // entre dos trozos salía como «��» y la comparación fallaba en falso.
    p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8');
    p.stdout.on('data', d => { out += d; });
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => resuelve({ code, out, err }));
  });
}
let tmpDir = null;
let promesaA;
if (process.argv.includes('--sin-historia')) {
  promesaA = Promise.resolve({ omitida: true });
} else try {
  const { ref, src } = fuenteAnterior();
  tmpDir = mkdtempSync(join(tmpdir(), 'armar-final-'));
  // La copia vive fuera del repo: sus imports relativos se vuelven
  // absolutos hacia el www/ de ESTE árbol, que es el que se prueba.
  const base = pathToFileURL(RAIZ).href.replace(/\/?$/, '/');
  const copia = src.replace(/from\s+'\.\.\/\.\.\//g, "from '" + base);
  if (/from\s+'\.\.?\//.test(copia)) throw new Error('la versión anterior trae un import relativo que no se supo reescribir');
  const archivo = join(tmpDir, 'armar-prompt-anterior.mjs');
  writeFileSync(archivo, copia);
  promesaA = Promise.all([correrHijo(pathToFileURL(archivo).href), correrHijo(deRaiz('netlify/functions/armar-prompt.mjs'))])
    .then(([viejo, nuevo]) => ({ ref, viejo, nuevo }));
} catch (e) {
  promesaA = Promise.resolve({ error: String((e && e.message) || e) });
}

// ── El Gemini simulado de B y C ─────────────────────────────────────
// Cada caso lleva su guion; AsyncLocalStorage hace que cada llamada a
// fetch sepa de qué caso viene aunque corran varios a la vez.
const als = new AsyncLocalStorage();
globalThis.fetch = (url, opciones) => {
  const guion = als.getStore();
  if (!guion) return Promise.reject(new Error('fetch fuera de un caso'));
  const n = guion.llamadas.length;
  guion.llamadas.push({ url: String(url), cuerpo: JSON.parse(opciones.body), t: Date.now() });
  const paso = guion.pasos[n];
  if (!paso) return Promise.reject(new Error('llamada de más a Gemini (#' + (n + 1) + ')'));
  const signal = opciones.signal;
  return new Promise((resuelve, rechaza) => {
    let t = null;
    if (!paso.cuelga) {
      t = setTimeout(() => resuelve({ status: paso.json.error ? 429 : 200, json: async () => paso.json }), paso.demoraMs || 0);
    }
    if (signal) {
      if (signal.aborted) { clearTimeout(t); rechaza(errorDeAborto()); }
      else signal.addEventListener('abort', () => { clearTimeout(t); rechaza(errorDeAborto()); });
    }
  });
};
const { handler } = await import(deRaiz('netlify/functions/armar-prompt.mjs'));
async function pedir(cuerpo, pasos) {
  const guion = { pasos, llamadas: [] };
  const t0 = Date.now();
  const r = await als.run(guion, () => handler(evento(cuerpo)));
  let b = null;
  try { b = JSON.parse(r.body); } catch { /* abajo */ }
  return { r, b, ms: Date.now() - t0, llamadas: guion.llamadas };
}

// Lo que haría el teléfono con esta pantalla y estas dos respuestas.
async function loQueHariaElTelefono(tel, primeraJson, segundaJson) {
  const primera = telLeerPrimera(tel.lectura, primeraJson);
  if (primera.error) return { error: primera.error };
  let bloque = null;
  const rev = await G.revisarYCorregirIA(primera.texto, tel.opcionesTel, async (b) => {
    bloque = b;
    return segundaJson ? telLeerSegunda(segundaJson) : null;
  });
  let texto = rev.texto;
  if (tel.lectura === 'sms' && !rev.gr.ok) texto = '⛔ [REVISAR — ' + rev.gr.criticos.map(c => c.id).join(', ') + '] ' + texto;
  return { primera: primera.texto, cortado: !!primera.cortado, rev, texto, bloque };
}

// La segunda vuelta que pide el teléfono, armada con los prompts del
// servidor (_srvSys/_srvUser), salvo donde el teléfono usa los suyos.
function segundaEsperada(tel, srv, bloque) {
  const user = tel.userPromptTel != null ? tel.userPromptTel : srv.userPrompt;
  if (tel.correccionEn === 'usuario') return { sistema: undefined, contents: [{ parts: [{ text: user + bloque }] }] };
  const turno = tel.rolUsuario ? { role: 'user', parts: [{ text: user }] } : { parts: [{ text: user }] };
  return { sistema: srv.systemPrompt + bloque, contents: [turno] };
}

function compararSegunda(sec, nombre, tel, srv, bloque, llamada) {
  const esp = segundaEsperada(tel, srv, bloque);
  const c = llamada.cuerpo;
  const sis = c.systemInstruction ? c.systemInstruction.parts[0].text : undefined;
  comprueba(sec, nombre + ': 2ª vuelta con el prompt que escribió el texto + el bloque de corrección',
    sis === esp.sistema, 'sistema: ' + JSON.stringify(String(sis).slice(-160)));
  comprueba(sec, nombre + ': 2ª vuelta con los turnos del teléfono', igual(c.contents, esp.contents),
    JSON.stringify(c.contents).slice(0, 200));
  comprueba(sec, nombre + ': 2ª vuelta con los parámetros de ' + tel.tipoGen,
    igual(c.generationConfig, N.configGeneracionIA(tel.tipoGen, N.MODELOS_REDACCION[0])), JSON.stringify(c.generationConfig));
  comprueba(sec, nombre + ': 2ª vuelta con MODELO_IA', llamada.url.includes('/models/' + N.MODELO_IA + ':'), llamada.url.slice(0, 90));
}

function compararFinal(sec, nombre, f, esp) {
  comprueba(sec, nombre + ': mismo texto final', f && f.texto === esp.texto,
    'servidor: ' + JSON.stringify(f && f.texto) + '\n        teléfono: ' + JSON.stringify(esp.texto));
  comprueba(sec, nombre + ': mismo diagnóstico completo del guardrail', f && igual(f.revision, esp.rev.gr),
    'servidor: ' + (f && f.revision && f.revision.resumen) + '\n        teléfono: ' + esp.rev.gr.resumen);
  comprueba(sec, nombre + ': mismo seRepitio/mejoro', f && f.seRepitio === esp.rev.seRepitio && f.mejoro === esp.rev.mejoro,
    JSON.stringify({ srv: f && [f.seRepitio, f.mejoro], tel: [esp.rev.seRepitio, esp.rev.mejoro] }));
  comprueba(sec, nombre + ': textoPrimero es lo que el teléfono guarda en memoria', f && f.textoPrimero === esp.primera && f.cortado === esp.cortado);
}

// ═════════════════════════════════════════════════════════════════════
// B · CON final, EL TEXTO SALE COMO LO DEJARÍA EL TELÉFONO
// ═════════════════════════════════════════════════════════════════════

// Precondición: los textos enlatados prueban lo que dicen probar.
{
  const criticos = (tel, t) => G.validarSalidaIA(G.limpiarFirmaChatIA(t, tel.opcionesTel.contexto), tel.opcionesTel).criticos.length;
  const pre = [
    ['ficha', 'limpia', 0], ['ficha', 'corregida', 0], ['ficha', 'rechazada', 1], ['ficha', 'peor', 2],
    ['recado', 'corregida', 0, 'recado'], ['recado', 'rechazada', 1, 'recado'],
    ['oferta', 'limpia', 0], ['libre', 'corregida', 0], ['libre', 'rechazada', 1],
    ['libreRecado', 'corregida', 0], ['libreRecado', 'rechazada', 1],
    ['negociacion', 'corregida', 0], ['negociacion', 'rechazada', 1],
    ['negDirecta', 'corregida', 0], ['negDirecta', 'rechazada', 1],
    ['legal', 'corregida', 0], ['legal', 'rechazada', 2],
    ['sms', 'limpia', 0], ['sms', 'corregida', 0], ['sms', 'rechazada', 1], ['sms', 'peor', 2],
    ['libreFormula', 'rechazada', 1], ['negociacionBanco', 'rechazada', 1], ['negDirectaFormula', 'rechazada', 1],
    ['legalAtentamente', 'limpia', 0], ['smsSeguimiento', 'rechazada', 1], ['smsSeguimiento', 'corregida', 0],
  ];
  for (const [pantalla, cual, esperado] of pre) {
    const tel = ESTADOS[pantalla]();
    const n = criticos(tel, T[pantalla][cual]);
    comprueba('B', `precondición · ${pantalla}/${cual} tiene ${esperado} crítico(s) con las opciones del teléfono`, n === esperado, 'tiene ' + n);
  }
  // Y los que miden el contexto dan OTRO resultado con otras opciones: si
  // no, no estarían midiendo nada.
  const conOtro = (pantalla, cual, cambio) => {
    const tel = ESTADOS[pantalla]();
    return criticos({ opcionesTel: { ...tel.opcionesTel, ...cambio } }, T[pantalla][cual]);
  };
  comprueba('B', 'precondición · libreFormula pasaría con el contexto de la ficha', conOtro('libreFormula', 'rechazada', { contexto: 'mensajes' }) === 0);
  comprueba('B', 'precondición · negociacionBanco pasaría con el contexto de la ficha', conOtro('negociacionBanco', 'rechazada', { contexto: 'mensajes' }) === 0);
  comprueba('B', 'precondición · negDirectaFormula pasaría con el contexto de la ficha', conOtro('negDirectaFormula', 'rechazada', { contexto: 'mensajes' }) === 0);
  comprueba('B', 'precondición · legalAtentamente reprobaría con el contexto de la ficha', conOtro('legalAtentamente', 'limpia', { contexto: 'mensajes' }) > 0);
  comprueba('B', 'precondición · smsSeguimiento pasaría si la etapa llevara monto', conOtro('smsSeguimiento', 'rechazada', { permitirCifras: true }) === 0);
}

async function casoB(nombre, pantalla, pasos) {
  const tel = ESTADOS[pantalla]();
  const cuerpo = { ...tel.cuerpo, final: true, ...(tel.revision ? { revision: tel.revision } : {}) };
  const { r, b, llamadas } = await pedir(cuerpo, pasos);
  const esp = await loQueHariaElTelefono(tel, pasos[0].json, pasos[1] && pasos[1].json);
  const f = b && b.final;
  comprueba('B', nombre + ': 200 con bloque final', r.statusCode === 200 && !!f, r.body.slice(0, 160));
  if (!f) return;
  if (esp.error) {
    comprueba('B', nombre + ': sin texto, el mismo motivo que el aviso del teléfono', f.ok === false && f.motivo === esp.error,
      'servidor: ' + f.motivo + '\n        teléfono: ' + esp.error);
    comprueba('B', nombre + ': sin texto no hay segunda vuelta', llamadas.length === 1);
    return;
  }
  comprueba('B', nombre + ': ok y sin nada pendiente', f.ok === true && f.pendiente === '' && f.correccion === null);
  compararFinal('B', nombre, f, esp);
  if (esp.bloque === null) {
    comprueba('B', nombre + ': una sola llamada a Gemini (el teléfono no pediría otra)', llamadas.length === 1, llamadas.length + ' llamadas');
  } else {
    comprueba('B', nombre + ': dos llamadas a Gemini', llamadas.length === 2, llamadas.length + ' llamadas');
    if (llamadas[1]) compararSegunda('B', nombre, tel, b, esp.bloque, llamadas[1]);
    if (tel.userPromptTel != null && pantalla === 'legal') {
      comprueba('B', nombre + ': el prompt del teléfono y el del servidor son el mismo', tel.userPromptTel === b.prompt);
    }
  }
  // Lo de siempre sigue viajando: un cliente que solo lea la respuesta
  // vieja no nota el modo final.
  comprueba('B', nombre + ': trae también prompts, modelo y gemini como siempre',
    typeof b.systemPrompt === 'string' && typeof b.modelo === 'string' && !!b.gemini);
}

const casosB = [
  ['ficha · limpia (con pensamiento y comillas)', 'ficha', [{ json: conPensamiento(T.ficha.limpia) }]],
  ['ficha · tuteo y firma → corregida', 'ficha', [{ json: R(T.ficha.rechazada) }, { json: R(T.ficha.corregida) }]],
  ['ficha · la segunda sale peor → se queda la primera', 'ficha', [{ json: R(T.ficha.rechazada) }, { json: R(T.ficha.peor) }]],
  ['ficha · la segunda da 429 → la primera, marcada', 'ficha', [{ json: R(T.ficha.rechazada) }, { json: ERROR_429 }]],
  ['ficha · recado que revela el asunto → corregido', 'recado', [{ json: R(T.recado.rechazada) }, { json: R(T.recado.corregida) }]],
  ['ficha · oferta del PAX y 4 líneas exactas', 'oferta', [{ json: R(T.oferta.limpia) }]],
  ['libre · tuteo → corregida', 'libre', [{ json: R(T.libre.rechazada) }, { json: R(T.libre.corregida) }]],
  ['libre · recado que revela el asunto → corregido', 'libreRecado', [{ json: R(T.libreRecado.rechazada) }, { json: R(T.libreRecado.corregida) }]],
  ['negociación · tuteo y firma → corregida con la cifra de la ficha', 'negociacion', [{ json: R(T.negociacion.rechazada) }, { json: R(T.negociacion.corregida) }]],
  ['libre · fórmula propia de Directos → corregida', 'libreFormula', [{ json: R(T.libreFormula.rechazada) }, { json: R(T.libre.corregida) }]],
  ['negociación · nombra al banco → corregida', 'negociacionBanco', [{ json: R(T.negociacionBanco.rechazada) }, { json: R(T.negociacion.corregida) }]],
  ['negociación directa · fórmula de negociación → corregida', 'negDirectaFormula', [{ json: R(T.negDirectaFormula.rechazada) }, { json: R(T.negDirecta.corregida) }]],
  ['legal · con «Atentamente» (solo legal lo deja pasar)', 'legalAtentamente', [{ json: R(T.legalAtentamente.limpia) }]],
  ['sms · seguimiento con cifra → corregida sin cifra', 'smsSeguimiento', [{ json: R(T.smsSeguimiento.rechazada) }, { json: R(T.smsSeguimiento.corregida) }]],
  ['negociación directa · tuteo → corregida', 'negDirecta', [{ json: R(T.negDirecta.rechazada) }, { json: R(T.negDirecta.corregida) }]],
  ['legal · tuteo y amenaza → corregida', 'legal', [{ json: R(T.legal.rechazada) }, { json: R(T.legal.corregida) }]],
  ['sms · limpia', 'sms', [{ json: R(T.sms.limpia) }]],
  ['sms · tuteo → corregida', 'sms', [{ json: R(T.sms.rechazada) }, { json: R(T.sms.corregida) }]],
  ['sms · la segunda sale peor → marca ⛔', 'sms', [{ json: R(T.sms.rechazada) }, { json: R(T.sms.peor) }]],
  ['sms · cortado por tokens → marca ⚠️', 'sms', [{ json: porTokens(T.sms.cortado) }]],
  ['ficha · la primera da 429', 'ficha', [{ json: ERROR_429 }]],
  ['ficha · la primera sin texto', 'ficha', [{ json: VACIA }]],
  ['sms · la primera sin texto', 'sms', [{ json: VACIA }]],
];
for (const [nombre, pantalla, pasos] of casosB) await casoB(nombre, pantalla, pasos);

// Los dos que no tienen pantalla: 400 claro y sin gastar a Gemini.
for (const [nombre, cuerpo, que] of [['directo', CUERPO_DIRECTO, "'directo'"], ['cobranza v2', CUERPO_V2, "'v2'"]]) {
  const { r, b, llamadas } = await pedir({ ...cuerpo, final: true }, []);
  comprueba('B', nombre + ' con final: 400 que dice por qué, sin llamar a Gemini',
    r.statusCode === 400 && llamadas.length === 0 && b && b.error && b.error.message.includes(que) && /ninguna pantalla/.test(b.error.message),
    r.statusCode + ' ' + r.body.slice(0, 160));
}

// NEGATIVO: sin revision.montoManualFicha la revisión de negociación ya no
// es la del teléfono (la cifra de la ficha sale como inventada). Si esto
// diera igual, B no estaría viendo las cifras autorizadas.
{
  const tel = ESTADOS.negociacion();
  const pasos = [{ json: R(T.negociacion.rechazada) }, { json: R(T.negociacion.corregida) }];
  const { b } = await pedir({ ...tel.cuerpo, final: true }, pasos);
  const esp = await loQueHariaElTelefono(tel, pasos[0].json, pasos[1].json);
  const f = b && b.final;
  comprueba('B', 'negativo · sin revision.montoManualFicha la revisión DIFIERE del teléfono (la cifra de la ficha sale inventada)',
    !!f && !igual(f.revision, esp.rev.gr) && f.revision && f.revision.criticos.some(x => x.id === 'cifras'),
    f && f.revision && f.revision.resumen);
}

// ═════════════════════════════════════════════════════════════════════
// C · EL TOPE DE 10 s: DOS PETICIONES CORTAS EN VEZ DE UNA QUE SE CORTE
// ═════════════════════════════════════════════════════════════════════

const TOPE_MS = 9500;   // Netlify corta a 10 s; se exige margen

async function c1() {
  // La primera tarda 4 s y sale rechazada: la segunda ya no cabe con
  // margen en lo que queda, y NO se intenta.
  const tel = ESTADOS.ficha();
  const p1 = [{ demoraMs: 4000, json: R(T.ficha.rechazada) }];
  const uno = await pedir({ ...tel.cuerpo, final: true }, p1);
  const f = uno.b && uno.b.final;
  const provisional = await loQueHariaElTelefono(tel, p1[0].json, null);   // la segunda "falla"
  comprueba('C', `lenta · contesta a tiempo con la primera (${uno.ms} ms)`, uno.ms < 8000, uno.ms + ' ms');
  comprueba('C', 'lenta · no intenta la segunda: una sola llamada', uno.llamadas.length === 1, uno.llamadas.length + ' llamadas');
  comprueba('C', 'lenta · marca pendiente la corrección y trae el paquete',
    !!f && f.pendiente === 'correccion' && !!f.correccion && f.correccion.receta === 'ficha' && f.seRepitio === false);
  comprueba('C', 'lenta · el texto provisional es la primera ya recortada y revisada, como la dejaría el teléfono',
    !!f && f.texto === provisional.texto && igual(f.revision, provisional.rev.gr));
  if (!f || !f.correccion) return null;
  // La segunda petición: solo el paquete.
  const p2 = [{ json: R(T.ficha.corregida) }];
  const dos = await pedir({ final: true, correccion: f.correccion }, p2);
  const g = dos.b && dos.b.final;
  const esp = await loQueHariaElTelefono(tel, p1[0].json, p2[0].json);
  comprueba('C', `lenta · 2ª petición: 200 con una sola llamada (${dos.ms} ms)`, dos.r.statusCode === 200 && dos.llamadas.length === 1 && !!g,
    dos.r.body.slice(0, 160));
  if (g) {
    compararFinal('C', 'lenta · 2ª petición', g, esp);
    comprueba('C', 'lenta · 2ª petición: ya no queda nada pendiente', g.pendiente === '' && g.correccion === null);
    if (dos.llamadas[0]) compararSegunda('C', 'lenta · 2ª petición', tel, uno.b, esp.bloque, dos.llamadas[0]);
  }
  return f.correccion;
}

async function c2() {
  // La primera es rápida pero la segunda no contesta: el reloj la corta
  // con lo que quedaba y se contesta A TIEMPO con la primera.
  const tel = ESTADOS.sms();
  const p1 = [{ json: R(T.sms.rechazada) }, { cuelga: true }];
  const uno = await pedir({ ...tel.cuerpo, final: true }, p1);
  const f = uno.b && uno.b.final;
  const provisional = await loQueHariaElTelefono(tel, p1[0].json, null);
  comprueba('C', `segunda colgada · la función se rinde sola entre 8 y ${TOPE_MS / 1000} s (${uno.ms} ms)`, uno.ms >= 8000 && uno.ms <= TOPE_MS, uno.ms + ' ms');
  comprueba('C', 'segunda colgada · sí la intentó (dos llamadas) y la aplazó',
    uno.llamadas.length === 2 && !!f && f.pendiente === 'correccion' && !!f.correccion);
  comprueba('C', 'segunda colgada · la provisional lleva la marca ⛔ de la tanda, como en el teléfono',
    !!f && f.texto === provisional.texto && f.texto.startsWith('⛔ [REVISAR — tuteo]'), f && f.texto);
  if (!f || !f.correccion) return;
  const p2 = [{ json: R(T.sms.corregida) }];
  const dos = await pedir({ final: true, correccion: f.correccion }, p2);
  const g = dos.b && dos.b.final;
  const esp = await loQueHariaElTelefono(tel, p1[0].json, p2[0].json);
  if (g) compararFinal('C', 'segunda colgada · 2ª petición', g, esp);
  else comprueba('C', 'segunda colgada · 2ª petición con bloque final', false, dos.r.body.slice(0, 160));
}

async function c3(paquete) {
  // La petición aparte tampoco consigue la segunda: entrega la primera
  // marcada y NO vuelve a aplazar (una sola repetición, siempre).
  if (!paquete) { comprueba('C', 'corrección colgada · (sin paquete de la prueba lenta)', false); return; }
  const tel = ESTADOS.ficha();
  const dos = await pedir({ final: true, correccion: paquete }, [{ cuelga: true }]);
  const g = dos.b && dos.b.final;
  const provisional = await loQueHariaElTelefono(tel, R(T.ficha.rechazada), null);
  comprueba('C', `corrección colgada · se rinde sola entre 8 y ${TOPE_MS / 1000} s (${dos.ms} ms)`, dos.ms >= 8000 && dos.ms <= TOPE_MS, dos.ms + ' ms');
  comprueba('C', 'corrección colgada · entrega la primera marcada (seRepitio, sin mejora) y no aplaza otra vez',
    !!g && g.texto === provisional.texto && g.seRepitio === true && g.mejoro === false && g.pendiente === '' && g.correccion === null
      && /tardó más de 8.5 s/.test(g.segundaError || ''), JSON.stringify(g && { p: g.pendiente, s: g.seRepitio, e: g.segundaError }));
}

async function c4() {
  // La primera no contesta: el mismo 504 de siempre, dentro de `final`.
  const tel = ESTADOS.ficha();
  const uno = await pedir({ ...tel.cuerpo, final: true }, [{ cuelga: true }]);
  const f = uno.b && uno.b.final;
  comprueba('C', `primera colgada · se rinde sola entre 8 y ${TOPE_MS / 1000} s (${uno.ms} ms)`, uno.ms >= 8000 && uno.ms <= TOPE_MS, uno.ms + ' ms');
  comprueba('C', 'primera colgada · final.ok false con el motivo del reloj, sin segunda vuelta',
    uno.r.statusCode === 200 && !!f && f.ok === false && /tardó más de 8.5 s/.test(f.motivo) && uno.llamadas.length === 1
      && uno.b.gemini && uno.b.gemini.error && uno.b.gemini.error.code === 504, f && f.motivo);
}

async function c5() {
  const malos = [
    ['sin objeto', 'x'],
    ['versión desconocida', { v: 2 }],
    ['receta desconocida', { v: 1, receta: 'directo', textoCrudo: 'Hola', opciones: {}, systemPrompt: '', userPrompt: 'x' }],
    ['sin texto', { v: 1, receta: 'ficha', textoCrudo: '', opciones: {}, systemPrompt: '', userPrompt: 'x' }],
    ['modelo con barra', { v: 1, receta: 'ficha', textoCrudo: 'Hola', opciones: {}, systemPrompt: 's', userPrompt: 'u', modelo: '../x' }],
  ];
  for (const [n, p] of malos) {
    const { r, b, llamadas } = await pedir({ final: true, correccion: p }, []);
    comprueba('C', 'paquete ' + n + ': 400 que dice qué tiene mal, sin llamar a Gemini',
      r.statusCode === 400 && llamadas.length === 0 && b && /No se pudo usar el paquete de corrección: /.test(b.error.message), r.body.slice(0, 140));
  }
}

const pC = Promise.all([c1().then(c3), c2(), c4(), c5()]);

// ═════════════════════════════════════════════════════════════════════
// D · LAS ANCLAS
// ═════════════════════════════════════════════════════════════════════
// Quita comentarios fuera de cadenas. No entiende expresiones regulares
// literales: solo se usa sobre las llamadas a revisarYCorregirIA, que no
// las llevan.
function sinComentarios(s) {
  let out = '', i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; }
      out += s.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const k = s.indexOf('*/', i + 2); i = k < 0 ? s.length : k + 2; continue; }
    out += c; i++;
  }
  return out;
}
const colapsa = s => s.replace(/\s+/g, ' ').trim();
// Las llamadas `await revisarYCorregirIA(…)` de un archivo, sin
// comentarios y con el espacio colapsado.
function llamadasAlGuardrail(src) {
  const out = [];
  let desde = 0;
  for (;;) {
    const p = src.indexOf('await revisarYCorregirIA(', desde);
    if (p < 0) break;
    let i = src.indexOf('(', p), prof = 0;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; } i = j; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (c === '(') prof++;
      else if (c === ')') { prof--; if (prof === 0) break; }
    }
    out.push(colapsa(sinComentarios(src.slice(p, i + 1))));
    desde = i + 1;
  }
  return out;
}

// Lo que el servidor copió de cada pantalla, tal como está hoy en www/.
const LLAMADAS = {
  'www/ia-mensajes.js': [
    "await revisarYCorregirIA(texto, {contexto:'mensajes', relacion:_iaRelacion, situacion:_iaEtapa, permitirCifras: _esRecado ? _cifrasRecado.length>0 : (incluirMontoEfectivo || !!String(_iaOferta||'').trim()), notaOferta:_esRecado?'':_iaOferta, lineasEsperadas:(lineasCustom&&lineasCustom>0)?lineasCustom:0, cifrasEsperadas: _esRecado ? _cifrasRecado : cifrasAutorizadasIA(saldoNum, cuotaNum, montoManual, diasEfectivos, c && c.numCliente, montoPropuesto, _acuerdo && _acuerdo.monto, c && c.pagosRealizados, c && c.numeroPagos, _iaOferta)}, (bloqueCorreccion) => segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:[{parts:[{text:(_srvUser||userPrompt)}]}], genCfg:configGeneracionIA('cobranza', MODELOS_REDACCION[0]), bloqueCorreccion}))",
  ],
  'www/ia-directos.js': [
    "await revisarYCorregirIA(texto, {contexto:'directos', relacion:V2D.relacion, permitirCifras: _esRecadoD ? _cifrasRecadoD.length>0 : (montoManual>0 || !!_ofertaD), notaOferta:_esRecadoD?'':_ofertaD, cifrasEsperadas: _esRecadoD ? _cifrasRecadoD : cifrasAutorizadasIA(montoManual, diasEfectivos, _cuentaD, _ofertaD)}, (bloqueCorreccion) => segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:(_srvUser?[{role:'user',parts:[{text:_srvUser}]}]:turnosFewShot), genCfg:configGeneracionIA('cobranza', MODELOS_REDACCION[0]), bloqueCorreccion}))",
    "await revisarYCorregirIA(texto, {contexto:'negociacion', permitirCifras:incluirMonto}, (bloqueCorreccion) => segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:systemPrompt, contents:[{parts:[{text:userPrompt}]}], genCfg:configGeneracionIA('negociacionDirecta', MODELOS_REDACCION[0]), bloqueCorreccion}))",
  ],
  'www/ia-negociacion.js': [
    "await revisarYCorregirIA(texto, {contexto:'negociacion', permitirCifras:incluirMontoEfectivoNeg, cifrasEsperadas:cifrasAutorizadasIA(saldoNum, cuotaNum, montoManualNeg, V2N.ofertaPax, c && c.numCliente, c && c.pagosRealizados, c && c.numeroPagos)}, (bloqueCorreccion) => segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:[{parts:[{text:(_srvUser||userPrompt)}]}], genCfg:configGeneracionIA('negociacion', MODELOS_REDACCION[0]), bloqueCorreccion}))",
  ],
  'www/ia-legal.js': [
    "await revisarYCorregirIA(texto, {contexto:'legal', permitirCifras:true}, (bloqueCorreccion) => segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:'', contents:[{parts:[{text:prompt+bloqueCorreccion}]}], genCfg:configGeneracionIA('legal', MODELOS_REDACCION[0]), bloqueCorreccion}))",
  ],
  'www/centro-envio.js': [
    "await revisarYCorregirIA(texto, {contexto:'mensajes', permitirCifras:incluirMonto, cifrasEsperadas:cifrasAutorizadasIA(saldoNum, cuotaNum, c && c.numCliente, c && c.pagosRealizados, c && c.numeroPagos)}, (bloqueCorreccion) => segundaVueltaIA({proxyUrl:GEMINI_PROXY_URL, systemPrompt:(_srvSys||systemPrompt), contents:[{parts:[{text:(_srvUser||userPrompt)}]}], genCfg:configGeneracionIA('sms', MODELOS_REDACCION[0]), bloqueCorreccion}))",
  ],
};
// Renglones sueltos (se comparan con el espacio colapsado): las lecturas
// copiadas y los campos del cuerpo de los que la receta saca cada opción.
const RENGLONES = {
  'www/ia-shared.js': [
    'const modelo = MODELO_IA;',
    'if (systemPrompt) cuerpo.systemInstruction = { parts: [{ text: systemPrompt + bloqueCorreccion }] };',
    'if (json.error) return null;',
    ".filter(p => !p.thought && p.text).map(p => p.text).join('').trim();",
    "return t ? t.replace(/^[\"'“]|[\"'”]$/g, '').trim() : null;",
  ],
  'www/centro-envio.js': [
    "let texto=(data.candidates?.[0]?.content?.parts||[]).filter(pt=>!pt.thought&&pt.text).map(pt=>pt.text).join('').trim();",
    "texto=texto.replace(/^[\"'“]|[\"'”]$/g,'').trim();",
    "if(!texto) throw new Error('Respuesta vacía.');",
    "if(data.candidates?.[0]?.finishReason==='MAX_TOKENS') texto='⚠️ [CORTADO — revisar antes de enviar] '+texto;",
    "if(!gr.ok) texto='⛔ [REVISAR — '+gr.criticos.map(c=>c.id).join(', ')+'] '+texto;",
    'const saldoNum=calcularSaldoConvenioIA(c);',
    'const incluirMonto = etapaObj.montoDefault;',
    'opciones:{ etapa:_smsEtapa, tono:_smsTono, extension:_smsExtension,',
  ],
  // v418: la entrada de la ficha y del número libre y lo común de la
  // negociación se mudaron a ia-entrada.js, que usan el teléfono y el
  // modo crudo del servidor. Las fórmulas se anclan allí; en cada
  // pantalla queda anclado de dónde sale cada dato de la hoja (`h.*`).
  'www/ia-entrada.js': [
    'etapa:h.etapa, objetivo:_arb.objetivoEf, tono:_arb.presionEf,',
    'relacion:h.relacion, sinCuenta:',
    'lineas: (lineasCustom>0?lineasCustom:0),',
    'incluirMonto: incluirMontoEfectivo,',
    'montoManual, atraso: diasEfectivos,',
    'perfil: perfilPago, contexto: h.contexto, oferta: h.oferta,',
    'acuerdo: _acuerdo || null,',
    'telefono, nombreGestor, firmaTel: firmaTelLinea,',
    'const saldoNum = montoManual>0 ? montoManual : calcularSaldoConvenioIA(c);',
    'const incluirMontoEfectivo = h.monto && cifraPermitidaIA(h.etapa);',
    "const diasEfectivos = (h.etapa!=='seguimiento' && !_arb.sit.sinDias && atrasoManual>0) ? atrasoManual : 0;",
    "const montoPropuesto = (h.cifra==='sugerido' && sugeridoManual>0 && propuestaPermitidaIA(h.etapa)) ? sugeridoManual : 0;",
    "const _cuentaD = String(h.cuenta||'').trim();",
    "const _ofertaD = String(h.oferta||'').trim();",
    // v421: el número libre calla los días en «Saber qué pasó» (sinDias), como la ficha.
    "const diasEfectivos = (h.escena!=='seguimiento' && !_arbD.sit.sinDias && diasManual>0) ? diasManual : 0;",
    'const montoManualNeg=numeroDeCampoIA(h.montoManual);',
  ],
  'www/ia-mensajes.js': [
    'etapa:_iaEtapa, objetivo:_iaObjetivo, tono:_iaTono, solucion:_iaSolucion, extension:_iaExtension,',
    'monto:_iaIncluirMonto, relacion:_iaRelacion, cifra:_iaCifra, contexto:_iaContexto, oferta:_iaOferta,',
    "montoManual:campoTexto('ia-monto-manual'), atraso:campoTexto('ia-atraso-manual'),",
    "pagoSugerido:campoTexto('ia-pago-sugerido'),",
    'const _cifrasRecado = cifrasAutorizadasIA(firmaTelLinea, telefono);',
  ],
  'www/ia-directos.js': [
    "cliente:{ nombre, numCliente:(campoTexto('dir-cuenta')||'').trim() },",
    "variante:'libre',",
    'nombre, nombreGestor, firmaTel:firmaTelLinea,',
    'tono:V2D.presion, relacion:V2D.relacion,',
    'contexto:detalle, incluirMonto:montoManual>0,',
    'oferta:_ofertaD,',
    'montoManual, atraso:diasEfectivos,',
    "cuenta:campoTexto('dir-cuenta'), oferta:campoTexto('dir-oferta'),",
    "escena:V2D.escena, resultado:V2D.resultado, presion:V2D.presion, relacion:V2D.relacion,",
    'const _cifrasRecadoD = cifrasAutorizadasIA(firmaTelLinea, telefono);',
    'const incluirMonto=_dirNegIncluirMonto && montoNum>0;',
    'opciones:{ nombre, dijo, extension:_dirNegExtension, incluirMonto, monto:montoNum },',
  ],
  'www/ia-negociacion.js': [
    "montoManual:campoTexto('ia-monto-manual'),",
    'margen:V2N.margen, ofertaPax:V2N.ofertaPax,',
    'incluirMonto:incluirMontoEfectivoNeg, montoManual:saldoNum,',
    "if(V2N.fuente==='app' && !esRuta){ saldoNum=calcularSaldoConvenioIA(c); incluirMontoEfectivoNeg=saldoNum>0; }",
    "else if(V2N.fuente==='pax'){ saldoNum=_v2Dig(V2N.monto); incluirMontoEfectivoNeg=saldoNum>0; }",
    'else { saldoNum=0; incluirMontoEfectivoNeg=false; }',
  ],
  'www/ia-legal.js': [
    'opciones:{ mensajeCliente, tonoInstr:tonoObj.instr, extensionInstr, firmaTelLinea }',
  ],
};

const leerWww = rel => readFileSync(join(RAIZ, rel), 'utf8');
function revisarAnclas(fuentes) {
  const malas = [];
  for (const [rel, esperadas] of Object.entries(LLAMADAS)) {
    const hay = llamadasAlGuardrail(fuentes[rel]);
    if (hay.length !== esperadas.length) malas.push(`${rel}: ${hay.length} llamada(s) a revisarYCorregirIA, se esperaban ${esperadas.length}`);
    esperadas.forEach((e, i) => {
      if (hay[i] !== e) malas.push(`${rel}: la llamada ${i + 1} a revisarYCorregirIA cambió. Hoy dice:\n          ${hay[i] || '(no está)'}`);
    });
  }
  for (const [rel, renglones] of Object.entries(RENGLONES)) {
    const src = colapsa(fuentes[rel]);
    for (const r of renglones) if (!src.includes(colapsa(r))) malas.push(`${rel}: ya no dice «${r}»`);
  }
  return malas;
}
{
  const archivos = [...new Set([...Object.keys(LLAMADAS), ...Object.keys(RENGLONES)])];
  const fuentes = Object.fromEntries(archivos.map(f => [f, leerWww(f)]));
  const malas = revisarAnclas(fuentes);
  const total = Object.values(LLAMADAS).flat().length + Object.values(RENGLONES).flat().length;
  comprueba('D', `${total} anclas en ${archivos.length} archivos del teléfono siguen diciendo lo que copió el servidor`,
    malas.length === 0, malas.join('\n        ') + (malas.length ? '\n        → cambia recetaDelTelefono (armar-prompt.mjs) y la transcripción de esta herramienta, y luego el ancla.' : ''));
  // Prueba negativa: un cambio de contexto en una pantalla TIENE que saltar.
  const alterado = { ...fuentes, 'www/ia-negociacion.js': fuentes['www/ia-negociacion.js'].replace("contexto:'negociacion', permitirCifras:incluirMontoEfectivoNeg", "contexto:'mensajes', permitirCifras:incluirMontoEfectivoNeg") };
  const alterado2 = { ...fuentes, 'www/ia-shared.js': fuentes['www/ia-shared.js'].replace('const modelo = MODELO_IA;', "const modelo = 'otro';") };
  comprueba('D', 'negativo · un contexto cambiado en ia-negociacion.js lo detecta', revisarAnclas(alterado).length === 1);
  comprueba('D', 'negativo · un modelo cambiado en segundaVueltaIA lo detecta', revisarAnclas(alterado2).length === 1);
}

// ═════════════════════════════════════════════════════════════════════
// A · COMPARAR LO QUE CONTESTARON LOS DOS HIJOS
// ═════════════════════════════════════════════════════════════════════
const A = await promesaA;
let refA = '';
const notasA = [];
if (A.omitida) {
  notasA.push('  · OMITIDA a pedido (--sin-historia): sin la historia de git no hay versión anterior contra la que comparar. Córrela en local sin la opción.');
} else if (A.error) {
  comprueba('A', 'se pudo sacar de git la versión anterior de armar-prompt.mjs', false, A.error);
} else {
  refA = A.ref === 'HEAD' ? 'HEAD' : A.ref.slice(0, 7);
  const leer = (h, quien) => {
    if (h.code !== 0) { comprueba('A', 'el proceso de la versión ' + quien + ' terminó bien', false, h.err.slice(-400)); return null; }
    try { return JSON.parse(h.out); } catch (e) { comprueba('A', 'la versión ' + quien + ' devolvió JSON', false, h.out.slice(0, 200)); return null; }
  };
  const viejo = leer(A.viejo, 'anterior'), nuevo = leer(A.nuevo, 'nueva');
  if (viejo && nuevo) {
    comprueba('A', `los dos corrieron las mismas ${viejo.length} peticiones`, viejo.length === nuevo.length && viejo.length > 0);
    let iguales = 0;
    for (let i = 0; i < Math.min(viejo.length, nuevo.length); i++) {
      const a = JSON.stringify(viejo[i].r), b = JSON.stringify(nuevo[i].r);
      if (a === b) { iguales++; continue; }
      let k = 0; while (k < a.length && a[k] === b[k]) k++;
      comprueba('A', 'idéntica: ' + viejo[i].nombre, false,
        `difiere en el carácter ${k}:\n        antes: …${a.slice(Math.max(0, k - 60), k + 80)}\n        ahora: …${b.slice(Math.max(0, k - 60), k + 80)}`);
    }
    comprueba('A', `sin final: ${iguales} de ${viejo.length} respuestas idénticas byte por byte a las de ${refA} (estado, encabezados y cuerpo)`,
      iguales === viejo.length);
    // Que la comparación mire algo: la mayoría de los casos llegan a Gemini
    // y devuelven prompts de verdad.
    const conPrompt = nuevo.filter(x => x.r && typeof x.r.body === 'string' && x.r.body.includes('"systemPrompt"')).length;
    comprueba('A', `${conPrompt} de esas respuestas traen prompts armados (la comparación no es sobre cuerpos vacíos)`, conPrompt >= 40);
  }
}
if (tmpDir) { try { rmSync(tmpDir, { recursive: true, force: true }); } catch { /* es temporal */ } }

await pC;

// ═════════════════════════════════════════════════════════════════════
console.log('');
const TITULOS = {
  A: 'A · sin final, la respuesta de antes byte por byte' + (refA ? ' (contra ' + refA + ')' : ''),
  B: 'B · con final, revisado como en el teléfono',
  C: 'C · el tope de 10 s: dos peticiones cortas',
  D: 'D · las anclas al código del teléfono',
};
for (const sec of ['A', 'B', 'C', 'D']) {
  console.log('  ── ' + TITULOS[sec] + ' ──');
  if (sec === 'A') for (const nota of notasA) console.log(nota);
  const propios = [...hechos, ...fallos].filter(x => x.sec === sec);
  // Los aciertos de B son muchos: se resumen; los fallos van enteros.
  if (sec === 'B') {
    console.log(`  ✓ ${propios.filter(x => x.linea.startsWith('  ✓')).length} comprobaciones sobre ${casosB.length} casos de las seis pantallas`);
    for (const x of propios.filter(x => x.linea.startsWith('  ✗'))) console.log(x.linea);
  } else {
    for (const x of propios) console.log(x.linea);
  }
  console.log('');
}
const total = hechos.length + fallos.length;
console.log('════ A: ' + (cuenta.A[0] - cuenta.A[1]) + '/' + cuenta.A[0] +
            ' · B: ' + (cuenta.B[0] - cuenta.B[1]) + '/' + cuenta.B[0] +
            ' · C: ' + (cuenta.C[0] - cuenta.C[1]) + '/' + cuenta.C[0] +
            ' · D: ' + (cuenta.D[0] - cuenta.D[1]) + '/' + cuenta.D[0] +
            ' · comprobaciones: ' + total + ' · PROBLEMAS: ' + fallos.length + ' ════');
console.log('');
process.exit(fallos.length ? 1 : 0);
