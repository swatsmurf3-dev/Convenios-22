// ═══════════════════════════════════════════════════════════════════
// herramientas/matriz-prompts.mjs — recorre TODAS las combinaciones
//
// QUÉ HACE. Arma el prompt de cada generador para cada combinación
// posible de sus chips y busca defectos que se pueden ver SIN llamar a
// Gemini: contradicciones, palancas muertas, bloques que no llegan,
// ejemplos que no miden lo que se pide, y prohibiciones que se pelean.
//
// POR QUÉ EXISTE. eval-motor.mjs mide la CALIDAD del texto que sale y
// para eso necesita API y cuota. Esto mide la COHERENCIA del texto que
// entra, cuesta cero y corre en el teléfono. Son complementarios: un
// prompt incoherente no se arregla con más temperatura.
//
//     node herramientas/matriz-prompts.mjs
//     node herramientas/matriz-prompts.mjs --ver visita/hoy/alta/largo
// ═══════════════════════════════════════════════════════════════════

import {
  SITUACIONES_V2, OBJETIVOS_V2, PRESIONES_V2, EXTENSIONES_V2,
  resolverSituacionV2,
  EXTENSIONES_IA, SOLUCIONES_IA, TONOS_IA, ETAPAS_IA, medirEjemploIA,
} from '../www/ia-nucleo.js';
import { RELACIONES_DIR2 } from '../www/ia-nucleo-dir.js';
import { RESPUESTAS_NEG2, EXTENSIONES_NEGOCIACION_IA } from '../www/ia-nucleo-neg.js';
import {
  armarCobranza, armarNegociacion, armarDirecto, armarSms, armarLegal,
} from '../netlify/functions/armar-prompt.mjs';

const VER = (process.argv.includes('--ver'))
  ? process.argv[process.argv.indexOf('--ver') + 1] : null;

const CLIENTE = {
  nombre: 'YANEZ ESPINOZA JORGE ALBERTO',
  numCliente: '#01-01-09305-1774743',
  diaPago: 'Martes', cuotaSemanal: 350,
  numeroPagos: 40, pagosRealizados: 26, tipo: 'convenio',
};
const CLIENTE_RUTA = { ...CLIENTE, tipo: 'ruta', cuotaSemanal: 0, numeroPagos: 0, pagosRealizados: 0 };

const fallos = [];
const avisos = [];
function fallo(caso, que) { fallos.push({ caso, que }); }
function aviso(caso, que) { avisos.push({ caso, que }); }

// ── Las comprobaciones ─────────────────────────────────────────────
function revisar(caso, systemPrompt, userPrompt, ctx = {}) {
  const p = String(systemPrompt || '');

  // 1. Interpolación fallida: un ${...} que no resolvió.
  if (/undefined|null(?![a-z])|NaN|\[object Object\]/.test(p)) {
    const m = p.match(/.{0,45}(undefined|NaN|\[object Object\]).{0,25}/);
    fallo(caso, 'valor sin resolver → …' + (m ? m[0].replace(/\n/g, ' ') : '') + '…');
  }

  // 2. Etiqueta de bloque SIN contenido detrás. Ojo: una etiqueta en su
  // propia línea seguida de texto es lo normal — lo que se busca es la
  // etiqueta seguida de línea en blanco o de otra etiqueta.
  const lineas = p.split('\n');
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i].trim();
    if (!/^\[[^\]]+\]$/.test(l)) continue;
    const sig = (lineas[i + 1] || '').trim();
    // Una etiqueta seguida de OTRA etiqueta es anidamiento legítimo aquí
    // (bloqueHoyIA vive dentro de [A QUIÉN LE ESCRIBES HOY]). Solo es
    // fallo si detrás no hay absolutamente nada.
    if (!sig) fallo(caso, 'bloque vacío: ' + l);
    else if (/^\[[^\]]+\]/.test(sig)) aviso(caso, 'etiqueta pegada a otra etiqueta: ' + l);
  }

  // 3. La longitud pedida contra la del ejemplo que se enseña.
  // v322: acepta "frases" — es la unidad de la banda de chat desde que la
  // cadencia es un párrafo corrido.
  const pedido = p.match(/(\d+)\s*a\s*(\d+)\s*(?:l[ií]nea|frase)/);
  const bloqueEj = p.split(/\[EJEMPLO — ASÍ SÍ\]|\[PATRÓN DE REFERENCIA\]/)[1];
  if (pedido && bloqueEj) {
    const ej = bloqueEj.split(/\n\n\[|\n\[[A-ZÁÉÍÓÚÑ]/)[0].trim();
    // UN DOCUMENTO NO SE MIDE ENTERO. El encabezado, "C. Nombre",
    // "Presente.", "Atentamente" y la firma son formato obligatorio y ya
    // suman seis renglones: contarlos hacía imposible que una
    // notificación pasara la banda corta, por breve que fuera su cuerpo.
    // v322: CUARTA copia de esta medida que había en el repo. Se llama a
    // la del núcleo, que ya distingue documento, párrafos, renglones y
    // frases. Las otras tres se unificaron en v321 y ésta se quedó
    // atrás — medía por renglones un ejemplo que ahora es un párrafo.
    const n = medirEjemploIA(ej);
    const min = Number(pedido[1]), max = Number(pedido[2]);
    if (n < min - 1 || n > max + 3) {
      fallo(caso, `se piden ${min}-${max} líneas y el ejemplo tiene ${n}`);
    }
  }

  // 4. Fórmula prohibida que el propio ejemplo usa.
  const listaProh = (p.match(/Fórmulas prohibidas[^\n]*|Está prohibido usar estas fórmulas[^\n]*/) || [''])[0];
  const prohibidas = (listaProh.match(/"([^"]+)"/g) || []).map(x => x.replace(/"/g, '').toLowerCase());
  if (bloqueEj && prohibidas.length) {
    const ej = bloqueEj.split(/\n\n\[/)[0].toLowerCase();
    for (const f of prohibidas) {
      if (ej.includes(f)) fallo(caso, `el EJEMPLO usa una fórmula prohibida: "${f}"`);
    }
  }

  // 5. Mensaje SIN cifras que enseña un ejemplo con hueco de dinero.
  if (ctx.sinCifras && bloqueEj && /\[monto\]|\$\s?\d/.test(bloqueEj.split(/\n\n\[/)[0])) {
    fallo(caso, 'mensaje SIN cifras pero el ejemplo lleva hueco de monto');
  }

  // 6. Remite a una sección que no existe.
  // La etiqueta declarada puede traer subtítulo ("[HOY — DATO REAL…]"),
  // así que se busca por prefijo y solo en principio de línea.
  for (const sec of ['CONSECUENCIAS PERMITIDAS', 'HOY', 'VOZ']) {
    if (!p.includes('[' + sec)) continue;
    const declarado = new RegExp('^\\[' + sec + '\\s*[\\]—]', 'm').test(p);
    // Remitir a una lista ausente es tolerable SI se declara su ausencia.
    const ausenciaDeclarada = sec === 'CONSECUENCIAS PERMITIDAS' && p.includes('[SIN CONSECUENCIAS]');
    if (!declarado && !ausenciaDeclarada) {
      fallo(caso, `remite a [${sec}] y esa sección no existe en el prompt`);
    }
  }

  // 7. Peso: cuántas órdenes recibe para el tamaño que va a escribir.
  const directivas = p.split('\n').filter(l => /^\s*-\s/.test(l)).length;
  if (pedido && Number(pedido[2]) <= 4 && directivas > 26) {
    aviso(caso, `${directivas} directivas para un mensaje de ${pedido[1]}-${pedido[2]} líneas`);
  }

  // 8b. El documento no puede recibir órdenes de mensaje de calle. Fue el
  // fallo real: APERTURA decía "preséntate", el ESQUELETO empezaba por
  // "saludo y presentación" y el FORMATO decía lo contrario. Ganó la
  // mayoría y el documento salió con "Estimado cliente, le saluda…".
  if (ctx.documento) {
    const brief = p.split('[BRIEF DE ESTE MENSAJE]')[1] || '';
    const trozo = brief.split('[FORMATO]')[0];
    if (/APERTURA:[^\n]*(preséntate|presentándote|saluda)/i.test(trozo))
      fallo(caso, 'documento con APERTURA de mensaje (manda saludar/presentarse)');
    if (/ESTRUCTURA:[^\n]*saludo y presentación/i.test(trozo))
      fallo(caso, 'documento con esqueleto que empieza por saludo');
    if (/CIERRE:[^\n]*qué cantidad y a qué hora/i.test(trozo))
      fallo(caso, 'documento con cierre que pide cantidad');
  }

  // 8. Firma duplicada / doble instrucción de cierre.
  if ((p.match(/Cierra con firma/g) || []).length > 1) fallo(caso, 'dos instrucciones de firma');

  return p;
}

// ── 1. COBRANZA · 6 situaciones × 3 objetivos × 3 presiones × 3 extensiones × 3 fuentes
let nCob = 0;
for (const sit of SITUACIONES_V2)
  for (const ob of OBJETIVOS_V2)
    for (const pr of PRESIONES_V2)
      for (const ex of EXTENSIONES_V2)
        for (const fuente of ['sin', 'app', 'pax'])
          for (const perfil of ['buena', 'regular', 'batallozo']) {
            const caso = `cobranza ${sit.v}/${ob.v}/${pr.v}/${ex.v}/${fuente}/${perfil}`;
            if (VER && caso.indexOf(VER) === -1) continue;
            const incluirMonto = fuente !== 'sin';
            const r = armarCobranza({
              cliente: CLIENTE,
              opciones: {
                variante: 'v2', etapa: sit.v, objetivo: ob.v, tono: pr.v,
                extension: ex.v, lineas: 0, incluirMonto,
                montoManual: fuente === 'pax' ? 4900 : 0,
                atraso: fuente === 'pax' ? 12 : 0,
                perfil, contexto: '', nombreGestor: 'Ubaldo',
                firmaTel: 'Tel. 834 000 0000', telefono: '834 000 0000',
                horaLimite: sit.hora ? '- Hora límite a usar HOY: 4:15pm.' : '',
              }, memoria: {},
            });
            revisar(caso, r.systemPrompt, r.userPrompt, { sinCifras: !incluirMonto, documento: sit.v === 'notificacion' });
            if (VER) { console.log('═'.repeat(60)); console.log(caso); console.log('═'.repeat(60)); console.log(r.systemPrompt); console.log('--- USER ---'); console.log(r.userPrompt); }
            nCob++;
          }

// Ruta: el cliente que no trae monto nunca.
for (const sit of SITUACIONES_V2)
  for (const ex of EXTENSIONES_V2) {
    const caso = `cobranza-RUTA ${sit.v}/${ex.v}`;
    if (VER) continue;
    const r = armarCobranza({
      cliente: CLIENTE_RUTA,
      opciones: { variante: 'v2', etapa: sit.v, objetivo: 'salida', tono: 'media', extension: ex.v, incluirMonto: false, perfil: null, nombreGestor: 'Ubaldo', firmaTel: 'Tel. 834' },
      memoria: {},
    });
    revisar(caso, r.systemPrompt, r.userPrompt, { sinCifras: true });
    nCob++;
  }

// ── 2. NEGOCIACIÓN
let nNeg = 0;
for (const chip of RESPUESTAS_NEG2)
  for (const ex of EXTENSIONES_NEGOCIACION_IA)
    for (const margen of ['', 'poco', 'mucho'])
      for (const incluirMonto of [true, false]) {
        const caso = `negociacion ${chip.v}/${ex.v}/${margen || 'sin-margen'}/${incluirMonto ? 'monto' : 'sin'}`;
        if (VER && caso.indexOf(VER) === -1) continue;
        const r = armarNegociacion({
          cliente: CLIENTE,
          opciones: { respuesta: chip.v, extension: ex.v, margen, incluirMonto, montoManual: incluirMonto ? 4900 : 0, detalle: 'me quedé sin trabajo esta semana', perfil: 'regular' },
          memoria: {},
        });
        revisar(caso, r.systemPrompt, r.userPrompt, { sinCifras: !incluirMonto });
        if (VER) { console.log('═'.repeat(60)); console.log(caso); console.log(r.systemPrompt); }
        nNeg++;
      }

// ── 3. DIRECTOS
let nDir = 0;
// Las MISMAS situaciones y objetivos que la ficha: desde v253 el número
// libre pasa por el motor unificado, y auditar ESCENAS_DIR2/RESULTADOS_DIR2
// era auditar tablas que la app ya no lee — 324 combinaciones de un motor
// que no corre. Los objetivos salen del árbitro, así que no se prueban
// combinaciones que la pantalla no puede producir.
for (const esc of SITUACIONES_V2)
  for (const res of resolverSituacionV2({ etapa: esc.v }).objetivosDisponibles)
    for (const pr of PRESIONES_V2)
      for (const ex of EXTENSIONES_IA)
        for (const rel of RELACIONES_DIR2) {
          const caso = `directo ${esc.v}/${res.v}/${pr.v}/${ex.v}/${rel.v}`;
          if (VER && caso.indexOf(VER) === -1) continue;
          const r = armarDirecto({
            opciones: { escena: esc.v, resultado: res.v, presion: pr.v, extension: ex.v, relacion: rel.v, nombre: 'Kenia', nombreGestor: 'Ubaldo', firmaTel: 'Tel. 834', detalle: '', monto: 0, dias: 0 },
            memoria: {},
          });
          revisar(caso, r.systemPrompt, r.userPrompt, { sinCifras: true });
          if (VER) { console.log('═'.repeat(60)); console.log(caso); console.log(r.systemPrompt); }
          nDir++;
        }

// ── 4. TANDA (centro de envío)
let nSms = 0;
for (const et of ETAPAS_IA)
  for (const to of TONOS_IA)
    for (const ex of EXTENSIONES_IA) {
      const caso = `tanda ${et.v}/${to.v}/${ex.v}`;
      if (VER && caso.indexOf(VER) === -1) continue;
      const r = armarSms({
        cliente: CLIENTE,
        opciones: { etapa: et.v, tono: to.v, extension: ex.v, incluirMonto: true, montoManual: 4900, nombreGestor: 'Ubaldo', firmaTel: 'Tel. 834', telefono: '834' },
        memoria: {},
      });
      revisar(caso, r.systemPrompt, r.userPrompt, {});
      if (VER) { console.log('═'.repeat(60)); console.log(caso); console.log(r.systemPrompt); }
      nSms++;
    }

// ── 5. LEGAL
let nLeg = 0;
for (const to of TONOS_IA)
  for (const ex of EXTENSIONES_IA) {
    const caso = `legal ${to.v}/${ex.v}`;
    if (VER && caso.indexOf(VER) === -1) continue;
    const r = armarLegal({
      opciones: { tono: to.v, extension: ex.v, mensajeCliente: 'ya no voy a pagar, mi contrato ya prescribió', firmaTel: 'Tel. 834' },
      memoria: {},
    });
    revisar(caso, r.systemPrompt, r.userPrompt, {});
    if (VER) { console.log('═'.repeat(60)); console.log(caso); console.log(r.systemPrompt); }
    nLeg++;
  }

// ── Informe ────────────────────────────────────────────────────────
if (VER) process.exit(0);
const total = nCob + nNeg + nDir + nSms + nLeg;
console.log(`\nCombinaciones armadas: ${total}`);
console.log(`  cobranza ${nCob} · negociación ${nNeg} · directos ${nDir} · tanda ${nSms} · legal ${nLeg}\n`);

function resumir(lista, titulo) {
  if (!lista.length) { console.log(`✓ ${titulo}: ninguno`); return; }
  const porQue = new Map();
  for (const f of lista) {
    const k = f.que.replace(/\d+/g, 'N');
    if (!porQue.has(k)) porQue.set(k, []);
    porQue.get(k).push(f.caso);
  }
  console.log(`${titulo}: ${lista.length} en ${porQue.size} tipos`);
  for (const [k, casos] of [...porQue.entries()].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n  · ${k}`);
    console.log(`    ${casos.length} combinación(es). Ej: ${casos.slice(0, 3).join(' | ')}`);
  }
}
resumir(fallos, '\nFALLOS');
resumir(avisos, '\n\nAVISOS');
process.exit(fallos.length ? 1 : 0);
