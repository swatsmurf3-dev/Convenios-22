#!/usr/bin/env node
/**
 * lexico-gestor.mjs — las frases que ningún gestor usa (v422)
 * ============================================================
 *
 * DE DÓNDE SALE
 * -------------
 * Angel leyó cinco mensajes que la app escribió de noche para el mismo
 * cliente ($518) y marcó frases que ningún gestor escribe o que el
 * cliente malinterpreta: «si le sirve», «para ver cómo lo acomodamos»,
 * «dejar de pensarlo cada semana», «sigo siendo el mismo de la vez
 * pasada», «nos quitamos ese pendiente de encima», «avíseme si le queda
 * bien», «revisemos de otra manera». Al rastrearlas, NO las inventaba el
 * modelo: el propio motor las dictaba —una apertura, una palanca, doce
 * cierres, cuarenta ejemplos— y dos de esos cierres además contradecían
 * la [LEY] del PAX («platicar qué opciones hay» sin oferta autorizada).
 *
 * La lista vive en UN sitio: FRASES_AJENAS_AL_GESTOR, en www/ia-guardrail.js,
 * que la usa para cazar en la salida la que el modelo escriba de todos
 * modos. Esta herramienta lee ESA lista; no lleva copia.
 *
 * QUÉ COMPRUEBA
 * -------------
 *   A · Cientos de prompts REALES, de todos los tipos que arma el servidor
 *       y el teléfono (cobranza en sus cuatro situaciones, tonos,
 *       extensiones, cifras y memorias; la ficha con cada alternativa y el
 *       recado a una referencia; el número libre; la negociación v2 y la
 *       v1 de la hoja; la negociación directa; Mensajes Directos; la
 *       respuesta legal; el Centro de envío): ninguna frase de la lista
 *       aparece, salvo dentro de la frase que la prohíbe.
 *   B · El guardrail caza cada frase: la de cada entrada, y —la prueba que
 *       no depende de la lista— las frases que Angel marcó y los cinco
 *       mensajes reales, cada uno con las que traía. Y ningún ejemplo del
 *       motor dispara la revisión (un ejemplo que la dispara es un ejemplo
 *       que enseña la frase).
 *   C · Ningún cierre ni palanca de cobranza ofrece opciones, alternativas
 *       ni revisiones: sin el bloque [OFERTA AUTORIZADA POR PAX] (o la
 *       alternativa que elige el gestor) la [LEY] no las permite, y una
 *       instrucción concreta le gana a la ley.
 *   D · Negativos, dentro de la misma corrida: una frase plantada en un
 *       pool pone roja la A; quitar cualquier entrada de la lista del
 *       guardrail pone roja la B; una salida plantada en un cierre pone
 *       roja la C. Un validador que nunca se vio fallar no es validador.
 *
 * Una frase cuenta como PROHIBIDA solo si, en la misma oración y ANTES de
 * ella, hay una marca de veto (PROHIBIDO, NUNCA, «Nada de», GASTADAS).
 * Una orden que dice «ofreciendo opciones, preguntando qué le acomoda» y
 * ocho palabras después «PROHIBIDO escribir…» sigue siendo una orden.
 *
 *     node herramientas/lexico-gestor.mjs .
 */
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = resolve(process.argv[2] && !process.argv[2].startsWith('--')
  ? process.argv[2] : join(dirname(fileURLToPath(import.meta.url)), '..'));
const imp = rel => import(pathToFileURL(join(RAIZ, rel)).href);

const G = await imp('www/ia-guardrail.js');
const N = await imp('www/ia-nucleo.js');
const NEG = await imp('www/ia-nucleo-neg.js');
const DIR = await imp('www/ia-nucleo-dir.js');
const E = await imp('www/ia-entrada.js');
const AP = await imp('netlify/functions/armar-prompt.mjs');

const LISTA = G.FRASES_AJENAS_AL_GESTOR;
let problemas = 0;
const mal = (sec, m) => { problemas++; console.log(`  ✗ ${sec} · ${m}`); };
const bien = m => console.log('  ✓ ' + m);

if (!Array.isArray(LISTA) || !LISTA.length) {
  console.log('✗ no encuentro FRASES_AJENAS_AL_GESTOR en www/ia-guardrail.js: sin lista no hay nada que comprobar.');
  process.exit(2);
}

// Azar sembrado: la corrida se puede repetir tal cual.
function sembrado(n) {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const MATH_RANDOM = Math.random;
Math.random = sembrado(422);
const uno = arr => arr[Math.floor(Math.random() * arr.length)];

// ═════════════════════════════════════════════════════════════════════
// LOS PROMPTS
// ═════════════════════════════════════════════════════════════════════
const CLIENTE = {
  nombre: 'YANEZ ESPINOZA JORGE ALBERTO', numCliente: '01-01-09305-1774743',
  cuotaSemanal: 685, numeroPagos: 52, pagosRealizados: 30,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
  diaPago: 'Sábado', zona: 'Ampliación Unidad Nacional',
};
const CLIENTE_RUTA = { ...CLIENTE, tipo: 'ruta', cuotaSemanal: 0, numeroPagos: 0, pagosRealizados: 0 };
const MEMORIAS = {
  vacia: {},
  previo: { misMensajes: 'Ayer se le escribió pidiendo confirmación de su pago.' },
  silencio: { misMensajes: 'Se le escribió el lunes y el miércoles. No ha contestado ninguno.', palancasGastadas: ['avance'] },
};
const NOTAS = ['', 'Pidió que pasara hoy por la tarde a su casa pero no me ha confirmado', 'no contesta desde el lunes'];
const FIRMA = { nombreGestor: 'Angel Ubaldo', firmaTel: '8341600611', telefono: '8341600611' };

// Texto que ve el modelo: sistema, usuario y los turnos de ejemplo.
function textoDe(r) {
  if (!r) return '';
  const partes = [r.systemPrompt, r.userPrompt, r.prompt];
  for (const c of [].concat(r.contents || [])) for (const p of [].concat((c && c.parts) || [])) partes.push(p && p.text);
  return partes.filter(x => typeof x === 'string' && x).join('\n');
}

function armarTodo(tiradas = 1) {
  const prompts = [];
  const va = (tipo, caso, f) => {
    try { prompts.push({ tipo, caso, texto: textoDe(f()) }); }
    catch (e) { prompts.push({ tipo, caso, texto: '', error: String(e && e.message || e) }); }
  };
  for (let t = 0; t < tiradas; t++) {
    // 1 · cobranza, panel v2 (las situaciones que sí ofrece la pantalla)
    for (const sit of N.SITUACIONES_V2)
      for (const ob of N.resolverSituacionV2({ etapa: sit.v }).objetivosDisponibles)
        for (const pr of N.PRESIONES_V2)
          for (const ex of N.EXTENSIONES_V2)
            for (const fuente of ['sin', 'app', 'pax'])
              for (const mem of Object.keys(MEMORIAS)) {
                const caso = `v2 ${sit.v}/${ob.v}/${pr.v}/${ex.v}/${fuente}/${mem}`;
                va('cobranza', caso, () => AP.armarCobranza({
                  cliente: uno([CLIENTE, CLIENTE, CLIENTE_RUTA]), memoria: MEMORIAS[mem],
                  opciones: { variante: 'v2', etapa: sit.v, objetivo: ob.v, tono: pr.v, extension: ex.v,
                    incluirMonto: fuente !== 'sin', montoManual: fuente !== 'sin' ? 2056 : 0, atraso: 3,
                    montoPropuesto: uno([0, 0, 900]), oferta: fuente === 'pax' ? 'Liq 1800 desc 3320 vig hoy' : '',
                    perfil: uno(['buena', 'regular', 'batallozo', null]), contexto: uno(NOTAS),
                    relacion: uno(['deudor', 'deudor', 'deudor', 'referencia']), nombreRef: uno(['', 'Rosa']),
                    acuerdo: uno([null, { fechaTxt: 'viernes 26 de septiembre', montoTxt: '$500' }]), ...FIRMA },
                }));
              }
    // 2 · cobranza desde la ficha: cada alternativa, deudor y recado
    for (const sit of N.SITUACIONES_V2)
      for (const sol of N.SOLUCIONES_IA)
        for (const ex of N.EXTENSIONES_IA)
          for (const rel of N.RELACIONES_V2)
            for (const pr of N.PRESIONES_V2) {
              const caso = `ficha ${sit.v}/${sol.v}/${ex.v}/${rel.v}/${pr.v}`;
              va(rel.v === 'referencia' ? 'recado' : 'cobranza', caso, () => AP.armarCobranza({
                cliente: CLIENTE, memoria: uno(Object.values(MEMORIAS)),
                opciones: { variante: 'ficha', etapa: sit.v, objetivo: 'hoy', tono: pr.v, extension: ex.v,
                  solucion: sol.v, relacion: rel.v, nombreRef: rel.v === 'referencia' ? uno(['', 'Rosa']) : '',
                  notaRecado: rel.v === 'referencia' ? uno(['', 'es su hermana', 'no contesta el titular']) : '',
                  incluirMonto: true, montoManual: 2056, atraso: 3, perfil: uno(['buena', 'regular', 'batallozo']),
                  contexto: uno(NOTAS), ...FIRMA },
              }));
            }
    // 3 · número libre por el camino del panel v2 del servidor
    for (const sit of N.SITUACIONES_V2)
      for (const ex of N.EXTENSIONES_IA)
        for (const rel of N.RELACIONES_V2)
          va('libre', `libre-v2 ${sit.v}/${ex.v}/${rel.v}`, () => AP.armarCobranza({
            cliente: { nombre: 'Rosa', numCliente: uno(['', '0139-02720-4774']) }, memoria: {},
            opciones: { variante: 'libre', etapa: sit.v, objetivo: 'hoy', tono: uno(['suave', 'media', 'alta']),
              extension: ex.v, relacion: rel.v, solucion: uno(N.SOLUCIONES_IA).v, nombreRef: '',
              incluirMonto: Math.random() < 0.5, montoManual: 850, sinCuenta: Math.random() < 0.5, ...FIRMA },
          }));
    // 4 · la hoja: número libre y negociación v1, desde los datos crudos
    const ahora = Date.UTC(2026, 8, 29, 18, 30);
    for (let i = 0; i < 90; i++) {
      const clave = '-N' + i;
      const gestor = { ahora: ahora + i * 36e5, zona: 'America/Monterrey', nombre: 'Angel Ubaldo', telControlaMx: '8341234567', telGestor: '8341600611' };
      va('libre', `hoja-libre ${i}`, () => E.desdeCrudoIA({ v: 1, tipo: 'libre', clave, gestor, memoria: {},
        hoja: { nombre: uno(['JUAN PEREZ LOPEZ', 'Rosa']), telefono: '8341234567', detalle: uno(['', 'no ha contestado los de ayer', 'es su hermana']),
          lineas: uno(['', '', '5']), monto: uno(['', '850', '1,200']), dias: uno(['', '9', '40']), cuenta: uno(['', '0139-02720-4774']),
          oferta: uno(['', 'Liquida con $3,320 hoy']), escena: uno(['visita', 'seguimiento', 'notificacion', 'dialogo']),
          resultado: uno(['hoy', 'salida']), presion: uno(['suave', 'media', 'alta']), relacion: uno(['deudor', 'deudor', 'referencia']),
          solucion: uno(N.SOLUCIONES_IA).v, extension: uno(['corto', 'normal', 'detallado']) } }).prompts);
      va('negociacion', `hoja-neg-v1 ${i}`, () => E.desdeCrudoIA({ v: 1, tipo: 'negociacion', clave, gestor, memoria: {},
        cliente: { ...uno([CLIENTE, CLIENTE_RUTA]), historialPagos: [{ fecha: '3/8/2026', monto: 685 }] },
        hoja: { entrada: uno(['me pagan hasta el viernes', 'ya pagué ayer en la tienda', 'no tengo, está muy difícil', '', 'eso es un robo, no debo eso']),
          extension: uno(['corto', 'normal', 'detallado']), monto: Math.random() < 0.6, montoManual: uno(['', '2500', '$900']),
          ofertaPax: uno(['', '', 'Liquida con 1800']) } }).prompts);
    }
    // 5 · negociación v2
    for (const chip of NEG.RESPUESTAS_NEG2)
      for (const ex of NEG.EXTENSIONES_NEGOCIACION_IA)
        for (const margen of ['', 'abono', 'pax'])
          for (const incluirMonto of [true, false])
            va('negociacion', `neg-v2 ${chip.v}/${ex.v}/${margen || 'menú'}/${incluirMonto ? 'monto' : 'sin'}`, () => AP.armarNegociacion({
              cliente: CLIENTE, memoria: {},
              opciones: { respuesta: chip.v, extension: ex.v, margen, ofertaPax: margen === 'pax' ? 'Liquida con 1800 hoy' : '',
                incluirMonto, montoManual: incluirMonto ? 2056 : 0, detalle: uno(['me quedé sin trabajo esta semana', '', 'ya pagué']),
                perfil: uno(['buena', 'regular', 'batallozo']) },
            }));
    // 6 · negociación directa (contacto fuera de la base)
    for (const ex of NEG.EXTENSIONES_NEGOCIACION_IA)
      for (const dijo of ['me pagan el viernes', 'ya pagué', 'no conozco a esa persona', 'no tengo dinero'])
        for (const incluirMonto of [true, false])
          va('negDirecta', `neg-dir ${ex.v}/${dijo}/${incluirMonto}`, () => AP.armarNegociacionDirecta({
            memoria: {}, opciones: { nombre: 'Rosa', dijo, extension: ex.v, incluirMonto, monto: 1200 } }));
    // 7 · Mensajes Directos (panel v2 del servidor)
    for (const esc of N.SITUACIONES_V2)
      for (const res of N.resolverSituacionV2({ etapa: esc.v }).objetivosDisponibles)
        for (const pr of N.PRESIONES_V2)
          for (const ex of N.EXTENSIONES_IA)
            for (const rel of DIR.RELACIONES_DIR2)
              va('directo', `directo ${esc.v}/${res.v}/${pr.v}/${ex.v}/${rel.v}`, () => AP.armarDirecto({
                memoria: {}, opciones: { escena: esc.v, resultado: res.v, tono: pr.v, extension: ex.v, relacion: rel.v,
                  nombre: 'Kenia', nombreGestor: 'Ubaldo', firmaTel: 'Tel. 834', detalle: uno(['', 'dice que le pagan el viernes']),
                  monto: uno([0, 1500]), dias: uno([0, 12]) } }));
    // 8 · respuesta legal
    for (const to of N.TONOS_IA)
      for (const ex of N.EXTENSIONES_IA)
        for (const m of ['ya no voy a pagar, mi contrato ya prescribió', 'me están acosando, los voy a denunciar', 'ese cobro no es mío'])
          va('legal', `legal ${to.v}/${ex.v}`, () => AP.armarLegal({ opciones: { mensajeCliente: m, tonoInstr: to.instr,
            extensionInstr: `El mensaje debe tener ${ex.instr}.`, firmaTelLinea: '8341234567 - 8341600611' } }));
    // 9 · Centro de envío (tanda)
    for (const et of N.ETAPAS_IA)
      for (const to of N.TONOS_IA)
        for (const ex of N.EXTENSIONES_IA)
          for (const incluirMonto of [true, false])
            va('sms', `tanda ${et.v}/${to.v}/${ex.v}/${incluirMonto}`, () => AP.armarSms({
              cliente: CLIENTE, memoria: {},
              opciones: { etapa: et.v, tono: to.v, extension: ex.v, incluirMonto, montoManual: incluirMonto ? 2056 : 0, ...FIRMA } }));
  }
  return prompts;
}

// ── ¿Está vetada en su propia oración? ───────────────────────────────
const VETO = /PROHIBID|Prohibid|prohibid|\bNUNCA\b|\bNunca\b|\bnunca\b|\bNada de\b|\bNADA DE\b|GASTADAS/;
function vetadaEnSuFrase(linea, idx) {
  const antes = linea.slice(0, idx);
  const cortes = [...antes.matchAll(/[.!?](?=\s|$)/g)];
  const desde = cortes.length ? cortes[cortes.length - 1].index + 1 : 0;
  return VETO.test(antes.slice(desde));
}

/** Las frases de la lista que aparecen fuera de su veto, por prompt. */
function barrer(prompts, lista = LISTA) {
  const hallazgos = new Map();
  for (const p of prompts) {
    for (const linea of p.texto.split('\n')) {
      if (!linea.trim()) continue;
      for (const f of lista) {
        const rx = new RegExp(f.rx.source, f.rx.flags.includes('g') ? f.rx.flags : f.rx.flags + 'g');
        for (const m of linea.matchAll(rx)) {
          if (vetadaEnSuFrase(linea, m.index)) continue;
          const k = f.nombre + ' | ' + linea.trim().slice(Math.max(0, linea.trim().indexOf(m[0]) - 50), linea.trim().indexOf(m[0]) + 70);
          const v = hallazgos.get(k) || { n: 0, tipo: p.tipo, caso: p.caso, frase: f.nombre, visto: m[0] };
          v.n++; hallazgos.set(k, v);
        }
      }
    }
  }
  return hallazgos;
}

// ═════════════════════════════════════════════════════════════════════
// A · LOS PROMPTS REALES
// ═════════════════════════════════════════════════════════════════════
console.log('\n── A · ninguna frase de la lista en los prompts reales (salvo en su veto) ──');
const t0 = Date.now();
const PROMPTS = armarTodo(1);
const porTipo = {};
let errores = 0;
for (const p of PROMPTS) {
  porTipo[p.tipo] = (porTipo[p.tipo] || 0) + 1;
  if (p.error) { errores++; if (errores <= 3) mal('A', `${p.caso} no se pudo armar: ${p.error}`); }
}
console.log(`  ${PROMPTS.length} prompts en ${((Date.now() - t0) / 1000).toFixed(1)} s · ` +
  Object.entries(porTipo).map(([k, v]) => `${k} ${v}`).join(' · '));
if (errores > 3) mal('A', `${errores} prompts no se pudieron armar en total`);
for (const tipo of ['cobranza', 'recado', 'libre', 'negociacion', 'negDirecta', 'directo', 'legal', 'sms'])
  if (!porTipo[tipo]) mal('A', `no se armó ningún prompt de tipo «${tipo}»: el barrido perdió un generador`);
const hallA = barrer(PROMPTS.filter(p => !p.error));
if (hallA.size) {
  const orden = [...hallA.entries()].sort((a, b) => b[1].n - a[1].n);
  for (const [k, v] of orden.slice(0, 25)) {
    mal('A', `«${v.frase}» ×${v.n} (${v.tipo}; primera: ${v.caso})\n        …${k.split(' | ')[1]}…`);
  }
  if (orden.length > 25) console.log(`    … y ${orden.length - 25} sitios más`);
} else {
  bien(`las ${LISTA.length} frases de la lista no aparecen en ninguno, fuera de su veto`);
}

// ═════════════════════════════════════════════════════════════════════
// B · EL GUARDRAIL LAS CAZA
// ═════════════════════════════════════════════════════════════════════
const ENVOLTORIO = t => `Buenas noches señor Rafael, soy Ubaldo, de Controla Mx, cobranza de Banco Azteca. ${t} ¿Paso hoy por su abono?`;
const cazadas = texto => {
  const r = G.validarSalidaIA(ENVOLTORIO(texto), { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [518] });
  const c = r.criticos.find(x => x.id === 'frases_ajenas');
  return c ? c.detalle : '';
};

// Lo que Angel marcó y los cinco mensajes reales que rechazó (del mismo
// cliente, $518, de noche). Es la prueba que NO sale de la lista: si alguien
// quita una entrada del guardrail, alguna de éstas deja de cazarse.
const MARCADAS = [
  'dígame si le sirve',
  'o platicamos para ver cómo lo acomodamos',
  'dejarlo resuelto es dejar de pensarlo cada semana',
  'sigo siendo el mismo de la vez pasada',
  'así nos quitamos ese pendiente de encima',
  'avíseme si le queda bien',
  'o lo revisemos de otra manera',
  'si prefiere resolverlo de otra manera',
  'le pregunto directo para no darlo por hecho',
  'mi registro marca un saldo de $518',
  'disculpe la interrupción a estas horas',
  'disculpe lo inoportuno',
  'le escribo brevemente y con toda atención',
  'la cuenta se mantiene protegida',
  // v423: «ando recorriendo la zona» salió de la lista: Angel lo escribe él
  // mismo (ronda 11 de PLAN-MENSAJES.md).
  'yo me acomodo a su hora',
];
const MENSAJES_REALES = [
  { t: 'Quería consultarle sobre mi registro actual que marca un saldo por $518. Si por alguna razón todavía no pasa a cubrirlo y prefiere que pasemos por su abono o lo revisemos de otra manera, avíseme qué le parece.',
    esperadas: ['mi registro', 'de otra manera', 'qué le parece'] },
  { t: 'Como el sábado pasado fue su día de pago, le pregunto esto para no darlo por hecho. Si por algo no se ha cubierto y prefiere que pasemos hoy mismo por su abono, avíseme si le queda bien.',
    esperadas: ['darlo por hecho', 'le queda bien'] },
  { t: 'Le escribo brevemente y con toda atención para informarle que mi registro marca hoy un saldo pendiente de $518.',
    esperadas: ['brevemente', 'mi registro'] },
  { t: 'Disculpe la interrupción a estas horas. Como dejarlo resuelto es dejar de pensarlo cada semana, así nos quitamos ese pendiente de encima, ¿le parece bien?',
    esperadas: ['interrupción', 'dejar de pensarlo', 'de encima', 'le parece bien'] },
  { t: 'Sigo siendo el mismo de la vez pasada. La cuenta suya se mantiene protegida sin perder lo que ya avanzó, o platicamos para ver de qué forma lo acomodamos, dígame si le sirve.',
    esperadas: ['el mismo', 'protegida', 'acomod', 'si le sirve'] },
];

function comprobarB(lista, silencioso) {
  let fallos = 0;
  const falla = m => { fallos++; if (!silencioso) mal('B', m); };
  const guardada = G.FRASES_AJENAS_AL_GESTOR.slice();
  if (lista !== guardada) G.FRASES_AJENAS_AL_GESTOR.splice(0, G.FRASES_AJENAS_AL_GESTOR.length, ...lista);
  try {
    for (const f of lista) {
      if (!f.rx.test(f.ejemplo)) falla(`«${f.nombre}»: su propia expresión no casa con su ejemplo`);
      const d = cazadas(f.ejemplo);
      if (!d || !d.includes(f.nombre)) falla(`«${f.nombre}»: el guardrail no lo caza en «${f.ejemplo}»`);
    }
    for (const m of MARCADAS) if (!cazadas(m)) falla(`frase que Angel marcó y el guardrail deja pasar: «${m}»`);
    for (const { t, esperadas } of MENSAJES_REALES) {
      const d = cazadas(t);
      for (const e of esperadas) if (!d.includes(e)) falla(`mensaje real «${t.slice(0, 50)}…»: no se reporta «${e}»`);
    }
  } finally {
    G.FRASES_AJENAS_AL_GESTOR.splice(0, G.FRASES_AJENAS_AL_GESTOR.length, ...guardada);
  }
  return fallos;
}

console.log('\n── B · el guardrail caza cada frase ──');
if (!comprobarB(LISTA, false))
  bien(`las ${LISTA.length} entradas, las ${MARCADAS.length} frases marcadas y los ${MENSAJES_REALES.length} mensajes reales salen como crítico (segunda vuelta)`);

// B3 · ningún ejemplo del motor dispara la revisión
{
  const ejemplos = [];
  const junta = (origen, v) => { for (const t of [].concat(v || [])) if (typeof t === 'string') ejemplos.push([origen, t]); };
  for (const [k, v] of Object.entries(N.EJEMPLOS_FEWSHOT_IA || {})) junta('EJEMPLOS_FEWSHOT_IA.' + k, v);
  for (const [k, v] of Object.entries(N.EJEMPLOS_FEWSHOT_LARGOS_IA || {})) junta('EJEMPLOS_FEWSHOT_LARGOS_IA.' + k, v);
  for (const [k, v] of Object.entries(N.EJEMPLOS_DIALOGO_IA || {})) junta('EJEMPLOS_DIALOGO_IA.' + k, v);
  junta('EJEMPLOS_NOTIF_SIN_MONTO_IA', N.EJEMPLOS_NOTIF_SIN_MONTO_IA);
  junta('EJEMPLOS_RECADO_IA', N.EJEMPLOS_RECADO_IA);
  junta('EJEMPLOS_FEWSHOT_NEGOCIACION_IA', NEG.EJEMPLOS_FEWSHOT_NEGOCIACION_IA);
  junta('EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA', NEG.EJEMPLOS_FEWSHOT_NEG_YAPAGO_IA);
  for (const e of [].concat(DIR.FEWSHOT_DIR_V2 || [])) junta('FEWSHOT_DIR_V2', e && e.out);
  let sucios = 0;
  for (const [origen, t] of ejemplos) {
    const hits = LISTA.filter(f => f.rx.test(t));
    if (hits.length) { sucios++; mal('B', `${origen} enseña ${hits.map(h => '«' + h.nombre + '»').join(', ')}: …${t.slice(0, 80)}…`); }
  }
  if (!ejemplos.length) mal('B', 'no encontré ni un ejemplo del motor: cambió el formato de los pools');
  else if (!sucios) bien(`ninguno de los ${ejemplos.length} ejemplos del motor trae una frase de la lista`);
}

// ═════════════════════════════════════════════════════════════════════
// C · SIN BLOQUE DEL PAX, NINGÚN CIERRE NI PALANCA OFRECE SALIDAS
// ═════════════════════════════════════════════════════════════════════
// Los pools que sortea la cobranza para cerrar, apoyarse y persuadir. Se
// dejan fuera, a propósito, las entradas que solo existen CON la oferta
// capturada (`requiere: 'montoAutorizado'`) y ALTERNATIVAS_IA, que solo
// entra cuando el gestor eligió una alternativa: ahí la ley sí las deja
// nombrar. La negociación y «Saber qué pasó» tienen sus propias reglas.
const SALIDA = /\bopci[oó]n(?:es)?\b|\balternativas?\b|qu[eé]\s+se\s+puede\s+hacer|\brevis(?:ar|emos|amos)\s+juntos\b|\bde\s+otra\s+(?:manera|forma)\b|\bdar(?:le)?\s+salida\b/i;
function poolsDeCierre() {
  const out = [];
  const suma = (nombre, arr, texto = x => x) => { for (const x of [].concat(arr || [])) out.push([nombre, texto(x)]); };
  suma('PETICIONES_IA', N.PETICIONES_IA);
  suma('PETICIONES_SOLO_ABONO_IA', N.PETICIONES_SOLO_ABONO_IA);
  suma('PETICIONES_RESPUESTA_IA', N.PETICIONES_RESPUESTA_IA);
  suma('CIERRES_ESTILO_SUAVE_IA', N.CIERRES_ESTILO_SUAVE_IA);
  suma('SALIDA_HOY_IA', N.SALIDA_HOY_IA);
  suma('ANGULOS_IA', (N.ANGULOS_IA || []).filter(a => !(a.etapas || []).every(e => e === 'notificacion')), a => a.txt);
  suma('ANGULOS_SEGUIMIENTO_IA', N.ANGULOS_SEGUIMIENTO_IA, a => a.txt);
  for (const p of N.PERSUASION_IA || []) if (!p.requiere || p.requiere !== 'montoAutorizado') suma('PERSUASION_IA.' + p.v, p.mov);
  for (const b of N.BENEFICIOS_IA || []) if (!b.requiere || b.requiere !== 'montoAutorizado') suma('BENEFICIOS_IA.' + b.v, b.mov);
  suma('CIERRE_AMARRADO_IA', String(N.CIERRE_AMARRADO_IA || '').split('\n'));
  suma('CIERRE_AMARRADO_SUAVE_IA', String(N.CIERRE_AMARRADO_SUAVE_IA || '').split('\n'));
  return out;
}
function comprobarC(silencioso) {
  let fallos = 0;
  const entradas = poolsDeCierre();
  if (entradas.length < 50) { if (!silencioso) mal('C', `solo ${entradas.length} entradas: los pools de cierre cambiaron de forma`); return 1; }
  for (const [nombre, t] of entradas) {
    const m = String(t).match(SALIDA);
    if (!m || vetadaEnSuFrase(String(t), m.index)) continue;
    fallos++;
    if (!silencioso) mal('C', `${nombre} ofrece una salida sin el bloque del PAX («${m[0]}»): ${String(t).slice(0, 110)}`);
  }
  return fallos;
}
console.log('\n── C · sin el bloque del PAX, ningún cierre ni palanca de cobranza ofrece salidas ──');
if (!comprobarC(false)) bien(`${poolsDeCierre().length} entradas de cierres, ángulos, palancas y beneficios: ninguna ofrece opciones, alternativas ni revisiones`);

// ═════════════════════════════════════════════════════════════════════
// D · NEGATIVOS
// ═════════════════════════════════════════════════════════════════════
console.log('\n── D · negativos (cada comprobación TIENE que fallar con el fallo plantado) ──');
// D1 · una frase plantada en un pool
{
  const pools = [N.PETICIONES_IA, N.PETICIONES_SOLO_ABONO_IA, N.PETICIONES_RESPUESTA_IA];
  const copias = pools.map(p => p.slice());
  const plantada = 'Pregúntale si hoy le queda bien que pases por su abono.';
  for (const p of pools) p.splice(0, p.length, plantada);
  let prompts;
  try {
    prompts = [];
    for (const sit of ['visita', 'seguimiento'])
      for (const variante of ['v2', 'ficha'])
        prompts.push({ tipo: 'cobranza', caso: `negativo ${sit}/${variante}`, texto: textoDe(AP.armarCobranza({
          cliente: CLIENTE, memoria: {}, opciones: { variante, etapa: sit, objetivo: 'hoy', tono: 'media', extension: 'normal',
            incluirMonto: true, montoManual: 2056, ...FIRMA } })) });
  } finally { pools.forEach((p, i) => p.splice(0, p.length, ...copias[i])); }
  const h = barrer(prompts);
  if ([...h.values()].some(v => v.frase === 'le queda bien')) bien('D1 · «le queda bien» plantada en los pools de petición: la A la caza');
  else mal('D', 'D1 · se plantó «le queda bien» en los pools de petición y la A no la vio: el barrido no sirve');
}
// D2 · quitar cualquier entrada de la lista del guardrail
{
  let vistas = 0;
  for (let i = 0; i < LISTA.length; i++) {
    const sin = LISTA.filter((_, j) => j !== i);
    if (comprobarB(sin, true) > 0) vistas++;
    else mal('D', `D2 · quitando «${LISTA[i].nombre}» de la lista del guardrail la B siguió en verde: ninguna prueba depende de ella`);
  }
  if (vistas === LISTA.length) bien(`D2 · quitando cualquiera de las ${LISTA.length} entradas del guardrail, la B se pone roja`);
  if (comprobarB(LISTA, true) !== 0) mal('D', 'D2 · la lista no quedó como estaba después de la prueba');
}
// D3 · una salida plantada en un cierre
{
  const p = N.PETICIONES_RESPUESTA_IA;
  const copia = p.slice();
  p.push('Ofrécele pasar por su abono o platicar qué opciones hay si algo se le complicó.');
  let n;
  try { n = comprobarC(true); } finally { p.splice(0, p.length, ...copia); }
  if (n > 0) bien('D3 · «platicar qué opciones hay» plantada en PETICIONES_RESPUESTA_IA: la C la caza');
  else mal('D', 'D3 · se plantó una salida sin PAX en un cierre y la C no la vio');
}

Math.random = MATH_RANDOM;
console.log(`\n════ PROBLEMAS: ${problemas} ════\n`);
process.exit(problemas ? 1 : 0);
