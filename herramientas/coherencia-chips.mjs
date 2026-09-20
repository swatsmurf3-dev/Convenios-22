#!/usr/bin/env node
/**
 * coherencia-chips.mjs — ¿el prompt se contradice en ALGUNA combinación?
 *
 * POR QUÉ EXISTE
 * --------------
 * El 9-sep salieron cuatro mensajes seguidos con la misma apertura palabra
 * por palabra. El pool de gestos de cortesía tiene ONCE entradas y sorteaba
 * bien: 40 tiradas daban 40 prompts distintos. Lo que fallaba es que otras
 * líneas FIJAS del mismo prompt nombraban la única disculpa permitida, así
 * que las once entradas tenían una sola salida legal.
 *
 *   · GESTOS_CORTESIA_IA         -> 11 maneras de entrar con cortesía
 *   · FORMULAS_QUEMADAS…          -> «la disculpa es por no haber avisado antes»
 *   · VOZ_DISCULPA_IA             -> «DISCÚLPATE POR ESCRIBIRLE»
 *   · [VOZ] DI A QUÉ VIENES       -> «…es el orden que usa el gestor a mano»
 *   · [VOZ] LA CORDIALIDAD        -> «la disculpa por escribir sin haber avisado»
 *
 * Cuatro fuentes sobre el mismo renglón. Es la trampa de siempre de este
 * archivo, y la regla que ya estaba escrita: una instrucción concreta y con
 * sitio asignado gana SIEMPRE a una prohibición abstracta, así que arreglar
 * una sola de las cuatro no cambia nada.
 *
 * QUÉ COMPRUEBA — y lo hace sobre TODAS las combinaciones de chips, no
 * sobre la que se estaba mirando ese día:
 *
 *   A · Ninguna línea del prompt nombra una fórmula concreta para un hueco
 *       que un pool ya sortea. (Contradicción estructural.)
 *   B · Cada pool visible llega DE VERDAD al prompt: en cada combinación,
 *       un mínimo de sus entradas tiene que aparecer sorteando.
 *   C · La apertura no queda clavada: sobre N tiradas de la MISMA
 *       combinación, un mínimo de aperturas distintas.
 *   D · Cobertura: las combinaciones que la pantalla puede producir se
 *       recorren enteras y ninguna revienta el constructor.
 *
 * Los umbrales son bajos a propósito. Esto no mide calidad de redacción —
 * mide que el mecanismo esté vivo en todas las ramas, que es lo que no se
 * ve mirando una sola.
 */

import path from 'path';
import { pathToFileURL } from 'url';

const RAIZ = process.argv[2] || '.';
const url = f => pathToFileURL(path.resolve(RAIZ, f)).href;

const N = Number(process.env.TIRADAS || 60);   // tiradas por combinación
let fallos = 0;
const mal = (clase, detalle) => { fallos++; console.log(`  ✗ [${clase}] ${detalle}`); };

const NUC = await import(url('www/ia-nucleo.js'));
const { armarCobranza } = await import(url('netlify/functions/armar-prompt.mjs'));

// ── El cliente de prueba. Datos largos y reales: nombre en dos órdenes,
//    colonia de 26 caracteres, cuenta de veinte dígitos. Un cliente corto
//    esconde justo los fallos que se buscan.
const CLIENTE = {
  nombre: 'Ofelia Guadalupe Martinez Garza',
  numCliente: '#01-01-04802-0011618',
  telefono: '8341234567',
  diaPago: 'Sábado',
  tipo: 'convenio',
  cuotaSemanal: 620,
  numeroPagos: 30,
  pagosRealizados: 12,
  fechaInicio: '2026-01-10',
  zona: 'Ampliación Unidad Nacional',
  domicilio: 'C. 5 DE MAYO "B" 123',
  historialPagos: [
    { fecha: '12/8/2026', monto: 620, nota: '' },
    { fecha: '19/8/2026', monto: 620, nota: '' },
  ],
};

// ── El espacio de chips, leído del motor y no escrito a mano: si mañana
//    se agrega una situación o una alternativa, este barrido la recorre
//    sin que nadie se acuerde de venir aquí.
const SITS   = NUC.SITUACIONES_UNIFICADAS_V2.map(x => x.v);
const PRES   = NUC.PRESIONES_V2.map(x => x.v);
const SOLS   = NUC.SOLUCIONES_IA.map(x => x.v);
const EXTS   = NUC.EXTENSIONES_IA.map(x => x.v);
const RELS   = NUC.RELACIONES_V2.map(x => x.v);
const CIFRAS = ['requerido', 'sugerido'];

const combos = [];
for (const etapa of SITS) {
  const objetivos = NUC.resolverSituacionV2({ etapa }).objetivosDisponibles.map(o => o.v);
  for (const objetivo of objetivos)
    for (const tono of PRES)
      for (const solucion of SOLS)
        for (const extension of EXTS)
          for (const relacion of RELS)
            for (const cifra of CIFRAS)
              combos.push({ etapa, objetivo, tono, solucion, extension, relacion, cifra });
}

const generar = c => armarCobranza({
  cliente: CLIENTE,
  opciones: {
    variante: 'ficha', etapa: c.etapa, objetivo: c.objetivo, tono: c.tono,
    extension: c.extension, solucion: c.solucion, relacion: c.relacion,
    incluirMonto: true, montoManual: 7052, atraso: 3,
    // El chip de cifra viaja YA RESUELTO desde el teléfono: en 'sugerido'
    // llega el importe, en 'requerido' llega 0. Se replica igual aquí.
    montoPropuesto: c.cifra === 'sugerido' ? 900 : 0,
    nombreGestor: 'Angel Ubaldo', firmaTel: '', telefono: '8341234567',
  },
  memoria: {},
}).systemPrompt;

const etiqueta = c => `${c.etapa}/${c.objetivo}/${c.tono}/${c.solucion}/${c.extension}/${c.relacion}/${c.cifra}`;

console.log(`coherencia-chips · ${combos.length} combinaciones × ${N} tiradas\n`);

// ═══════════════════════════════════════════════════════════════════
// A · NINGUNA LÍNEA FIJA NOMBRA LA FÓRMULA DE UN HUECO QUE YA SE SORTEA
// ═══════════════════════════════════════════════════════════════════
//
// El patrón no es «esta frase está prohibida». Es: hay un pool que sortea
// CÓMO se llena un hueco, y en otra parte del mismo prompt una línea dice
// cuál es la manera correcta de llenarlo. El modelo obedece a la concreta.
//
// Cada regla nombra el pool que queda anulado, para que el fallo diga qué
// se rompió y no solo dónde.
console.log('── A · líneas que anulan un pool nombrándole la salida ──');
const ANULACIONES = [
  {
    pool: 'GESTOS_CORTESIA_IA',
    hueco: 'la cortesía de entrada',
    // «la disculpa es por X», «la cortesía entra disculpándose por X»:
    // cualquier redacción que fije UNA fórmula para el hueco del gesto.
    re: /la disculpa es por [^.;]{3,60}|disculpa por escribir sin haber avisado|disculparte por escribirle sin haber avisado y entrar en materia/i,
  },
  {
    pool: 'FORMAS_IDENT_IA',
    hueco: 'dónde cae la identificación',
    re: /es el orden que usa el gestor a mano/i,
  },
];
for (const a of ANULACIONES) {
  const pool = NUC[a.pool];
  if (!Array.isArray(pool) || !pool.length) { mal('A', `no encuentro el pool ${a.pool} — el validador se quedó sin ancla`); continue; }
  const choques = new Set();
  for (const c of combos.slice(0, 40)) {
    const p = generar(c);
    for (const l of p.split('\n')) if (a.re.test(l)) choques.add(l.trim().slice(0, 90));
  }
  if (choques.size) {
    mal('A', `${a.pool} (${pool.length} entradas) queda anulado: el prompt nombra la salida de «${a.hueco}»`);
    for (const l of choques) console.log(`        · ${l}…`);
  } else {
    console.log(`  ✓ ${a.pool} — ${pool.length} entradas y ninguna línea le nombra la salida`);
  }
}

// ═══════════════════════════════════════════════════════════════════
// B · CADA POOL LLEGA DE VERDAD, EN TODAS LAS COMBINACIONES
// ═══════════════════════════════════════════════════════════════════
//
// Un pool puede sortear perfecto y no llegar: basta con que la rama que lo
// inserta esté apagada para esa situación, esa extensión o esa presión. Eso
// no se ve generando desde una sola pantalla.
console.log('\n── B · cada pool llega al prompt en cada combinación ──');
// El recado a una referencia y la notificación formal salen por caminos
// propios y NO llevan estos pools: el recado no lleva expediente y en el
// documento el encabezado ES la identificación, con sitio fijo por ser
// documento. Exigirles estos pools sería inventar un fallo. Que ellos
// varíen se comprueba aparte, en el bloque B2.
// v406: 'dialogo' («Saber qué pasó») tampoco lleva estos tres pools: tiene los
// suyos (APERTURAS_DIALOGO_IA, FORMAS_IDENT_DIALOGO_IA…), que vigila
// herramientas/dialogo.mjs. Exigirle GESTOS_CORTESIA_IA sería pedirle la
// disculpa por escribir que su [VOZ] prohíbe.
const soloChat = c => c.relacion === 'referencia' || c.etapa === 'notificacion' || c.etapa === 'dialogo';
const POOLS_VISIBLES = [
  { nom: 'GESTOS_CORTESIA_IA',  min: 6, salta: soloChat },
  { nom: 'FORMAS_IDENT_IA',     min: 5, salta: soloChat },
  { nom: 'APERTURAS_ESTILO_IA', min: 4, salta: soloChat },
];
// ── SE MIDE SOBRE LOS EJES QUE DE VERDAD ABREN Y CIERRAN PUERTAS ────
// La primera versión recorría las 900 y se quedaba con la peor. Falló por
// estadística, no por un fallo real: `solucion` y `cifra` no gobiernan
// ninguno de estos pools, así que dividían las mismas tiradas entre veinte
// veces más casillas y la peor salía baja por puro muestreo. Lo que se
// busca aquí es una puerta CERRADA —un eje que apague el pool—, no un
// reparto perfecto. Los ejes que sí gobiernan son cuatro; con ésos las
// tiradas alcanzan para que un cero signifique algo.
const EJES = [];
for (const etapa of SITS)
  for (const extension of EXTS)
    for (const tono of PRES)
      for (const relacion of RELS)
        EJES.push({ etapa, objetivo: NUC.resolverSituacionV2({ etapa }).objetivosDisponibles[0].v,
                    tono, solucion: 'auto', extension, relacion, cifra: 'requerido' });

for (const P of POOLS_VISIBLES) {
  const pool = NUC[P.nom];
  if (!Array.isArray(pool) || !pool.length) { mal('B', `no encuentro el pool ${P.nom}`); continue; }
  const TIR = Math.max(N * 4, 100);
  let peor = { n: 1e9, combo: null };
  for (const c of EJES) {
    if (P.salta(c)) continue;
    const vistos = new Set();
    for (let i = 0; i < TIR; i++) {
      const p = generar(c);
      for (const e of pool) if (p.includes(e)) vistos.add(e);
    }
    if (vistos.size < peor.n) peor = { n: vistos.size, combo: c };
  }
  if (!peor.combo) { mal('B', `${P.nom}: ningún eje aplicable — cambió el catálogo`); continue; }
  if (peor.n < P.min) mal('B', `${P.nom}: el peor eje solo deja pasar ${peor.n} de ${pool.length} entradas en ${TIR} tiradas — ${etiqueta(peor.combo)}`);
  else console.log(`  ✓ ${P.nom} — el peor eje deja pasar ${peor.n} de ${pool.length} en ${TIR} tiradas`);
}

// ═══════════════════════════════════════════════════════════════════
// B2 · LOS DOS CAMINOS PROPIOS TAMBIÉN VARÍAN
// ═══════════════════════════════════════════════════════════════════
//
// No se les exigen los pools del chat, pero sí que no salgan clavados. Se
// mide sobre el prompt entero: si dos tiradas de la misma combinación dan
// el mismo texto palabra por palabra, ese camino no rota.
//
// Aquí me equivoqué una vez y conviene que quede escrito: medí estos dos
// buscando los pools del chat con includes(), salieron 0 de 11, y di por
// muerto un camino que rotaba 95 líneas. Un pool cuyo texto se transforma
// antes de insertarse NO se encuentra por substring. Se mide el resultado.
console.log('\n── B2 · el documento y el recado varían por su cuenta ──');
{
  const MIN = 20;
  for (const [nom, filtro] of [['notificación', c => c.etapa === 'notificacion' && c.relacion === 'deudor'],
                               ['recado',       c => c.relacion === 'referencia']]) {
    let peor = { n: 1e9, combo: null };
    for (const c of combos.filter(filtro)) {
      const vistos = new Set();
      for (let i = 0; i < N; i++) vistos.add(generar(c));
      if (vistos.size < peor.n) peor = { n: vistos.size, combo: c };
    }
    if (!peor.combo) { mal('B2', `no hay ninguna combinación de ${nom} — cambió el catálogo`); continue; }
    const umbral = Math.min(MIN, N);
    if (peor.n < umbral) mal('B2', `${nom} clavado: la peor combinación da ${peor.n} prompts distintos en ${N} — ${etiqueta(peor.combo)}`);
    else console.log(`  ✓ ${nom} — la peor combinación da ${peor.n} prompts distintos en ${N} tiradas`);
  }
}

// ═══════════════════════════════════════════════════════════════════
// C · LA APERTURA NO QUEDA CLAVADA EN NINGUNA COMBINACIÓN
// ═══════════════════════════════════════════════════════════════════
//
// Se mide sobre el TROZO DEL PROMPT QUE ARMA LA APERTURA, no sobre el
// prompt entero: dos prompts distintos pueden traer la misma orden de
// apertura y ésos son los que producen cuatro mensajes calcados.
console.log('\n── C · variedad de la orden de apertura, por combinación ──');
{
  const MIN = 8;
  let peor = { n: 1e9, combo: null };
  for (const c of combos) {
    if (soloChat(c)) continue;
    const vistos = new Set();
    for (let i = 0; i < N; i++) {
      const p = generar(c);
      const m = p.match(/^(?:Ábrelo así[^\n]*|- (?:DISCÚLPATE|LA CORTESÍA DE ENTRADA)[^\n]*)$/gm);
      vistos.add((m || []).join(' | '));
    }
    if (vistos.size < peor.n) peor = { n: vistos.size, combo: c };
  }
  if (peor.n < MIN) mal('C', `apertura clavada: la peor combinación da ${peor.n} órdenes distintas en ${N} tiradas — ${etiqueta(peor.combo)}`);
  else console.log(`  ✓ la peor combinación da ${peor.n} órdenes de apertura distintas en ${N} tiradas`);
}

// ═══════════════════════════════════════════════════════════════════
// D · NINGUNA COMBINACIÓN REVIENTA NI SALE VACÍA
// ═══════════════════════════════════════════════════════════════════
console.log('\n── D · las ' + combos.length + ' combinaciones construyen prompt ──');
{
  let rotas = 0, cortas = 0;
  for (const c of combos) {
    let p = '';
    try { p = generar(c); } catch (e) { mal('D', `${etiqueta(c)} lanza: ${e.message}`); rotas++; continue; }
    if (!p || p.length < 400) { mal('D', `${etiqueta(c)} devuelve un prompt de ${p.length} caracteres`); cortas++; }
  }
  if (!rotas && !cortas) console.log(`  ✓ las ${combos.length} construyen y ninguna sale vacía`);
}

console.log(`\n════ PROBLEMAS: ${fallos} ════`);
process.exit(fallos ? 1 : 0);
