#!/usr/bin/env node
/**
 * dialogo.mjs — vigila la situación «🗣️ Saber qué pasó» (v406)
 *
 * POR QUÉ EXISTE
 * --------------
 * Esta situación relaja TRES reglas del motor de siempre y solo aquí: puede
 * hablar de sí misma en primera persona («mi trabajo es…»), puede decir en
 * general que buscará opciones para el cliente, y cierra con una despedida
 * cordial. Un relajo que se escapa a las otras situaciones es un mensaje de
 * cobro diciendo «mi trabajo es…»; un relajo que se cierra por accidente es
 * una situación que vuelve a escribir un cobro de hoy. Nadie lo notaría a
 * simple vista, y por eso se mide.
 *
 * QUÉ COMPRUEBA
 * -------------
 *  A. El contrato de la situación: presión tope Media, sin cifra sugerida,
 *     sin oferta, sin objetivo «hoy».
 *  B. Los pools: tamaño mínimo, sin frases entre comillas (frases-dictadas
 *     las vigila en general; aquí también, sobre los pools nuevos).
 *  C. Los ejemplos, uno por uno: identidad completa, el monto SIEMPRE como
 *     « de [monto]» (de ahí se deriva la versión sin cifra), frases y bloques
 *     dentro de su banda, nada de planes ni descuentos, y el guardrail los
 *     deja pasar con situacion:'dialogo' — con y sin cifra.
 *  D. El relajo es EXACTO: sin situacion, el guardrail sigue marcando
 *     «mi trabajo es»; con ella, deja de marcarlo pero conserva las demás
 *     muletillas.
 *  E. El prompt ya armado, en todas las combinaciones de chips: lleva lo de
 *     esta situación y NADA de lo que la contradice (cierre amarrado, bloque
 *     de intercambio, oferta, pago sugerido, palancas, «un solo párrafo»).
 *  F. Que cada pool llegue de verdad al prompt y que la banda pedida sea la
 *     que se enseña.
 *  G. El número de cuenta: el ejemplo lo lleva cuando la [LEY] lo pide y no
 *     lo lleva cuando no.
 *  H. Las otras situaciones no se contagian.
 *  I. (v421) El número libre de la hoja (libreIA, teléfono y servidor)
 *     tampoco manda los días de atraso, como la ficha; en «Visita hoy» sí.
 *
 *     node herramientas/dialogo.mjs .
 */
import path from 'path';
import { pathToFileURL } from 'url';

const RAIZ = process.argv[2] || '.';
const url = f => pathToFileURL(path.resolve(RAIZ, f)).href;

let fallos = 0;
const mal = (clase, detalle) => { fallos++; console.log(`  ✗ [${clase}] ${detalle}`); };
const bien = m => console.log('  ✓ ' + m);

const N = await import(url('www/ia-nucleo.js'));
const G = await import(url('www/ia-guardrail.js'));
const { armarCobranza } = await import(url('netlify/functions/armar-prompt.mjs'));

const limpiar = e => String(e).replace(/^`?"/, '').replace(/"`?$/, '');
const conDatos = e => limpiar(e).replace(/\[número de cliente\]/g, '01-01-09305-1774743').replace(/\[monto\]/g, '$2,056');
const frases = t => (t.replace(/\[[^\]]+\]/g, 'x').match(/[.?!]+(?=\s|"|$)/g) || []).length;
const bloques = t => limpiar(t).split(/\n\s*\n/).length;

console.log('dialogo · «Saber qué pasó»\n');

// ── A · el contrato de la situación ─────────────────────────────────
console.log('── A · el contrato ──');
if (!N.DIALOGO_ACTIVO) { console.log('  ~ DIALOGO_ACTIVO está en false: la situación está retirada. Nada que comprobar.'); process.exit(0); }
{
  const arb = N.resolverSituacionV2({ etapa: 'dialogo', objetivo: 'hoy', presion: 'alta', extension: 'corto' });
  if (arb.sit.v !== 'dialogo') mal('A', 'la situación no está en la tabla');
  if (arb.presionEf !== 'media') mal('A', `presión Alta debía recortarse a Media y sale ${arb.presionEf}`);
  if (arb.extensionEf !== 'corto') mal('A', `extensión Corto debía respetarse y sale ${arb.extensionEf}`);
  if (arb.objetivosDisponibles.some(o => o.v === 'hoy')) mal('A', 'el objetivo «hoy» sigue disponible');
  if (arb.etapaObj.noAfirma) mal('A', 'noAfirma debía ser false: esta situación afirma el atraso');
  if (N.propuestaPermitidaIA('dialogo')) mal('A', 'el pago sugerido no puede entrar: pide una cantidad');
  if (!N.cifraPermitidaIA('dialogo')) mal('A', 'el monto en atraso SÍ puede entrar');
  if (!N.SITUACIONES_UNIFICADAS_V2.some(x => x.v === 'dialogo')) mal('A', 'no está en el catálogo que ven las pantallas');
  if (fallos === 0) bien('presión tope Media · sin sugerido · sin objetivo «hoy» · afirma el atraso');
}

// ── B · los pools ────────────────────────────────────────────────────
console.log('\n── B · los pools ──');
const POOLS = [
  ['APERTURAS_DIALOGO_IA', 8], ['FORMAS_IDENT_DIALOGO_IA', 5], ['PETICIONES_DIALOGO_IA', 8],
  ['ANGULOS_DIALOGO_IA', 8], ['CIERRES_ESTILO_DIALOGO_IA', 5],
  ['ESQUELETOS_DIALOGO_CORTOS_IA', 4], ['ESQUELETOS_DIALOGO_IA', 4], ['ESQUELETOS_DIALOGO_LARGOS_IA', 4],
];
for (const [nom, min] of POOLS) {
  const p = N[nom];
  if (!Array.isArray(p) || p.length < min) { mal('B', `${nom}: ${p ? p.length : 0} entradas, mínimo ${min}`); continue; }
  const dictadas = p.filter(x => /["“”«»]/.test(x));
  if (dictadas.length) mal('B', `${nom}: ${dictadas.length} entrada(s) traen una frase entre comillas — el modelo la copiaría: «${dictadas[0].slice(0, 60)}»`);
  else bien(`${nom} — ${p.length} entradas, ninguna dicta una frase`);
}
for (const [nom, txt] of [['INSTR_DIALOGO_IA', N.INSTR_DIALOGO_IA], ['VOZ_DIALOGO_IA', N.VOZ_DIALOGO_IA], ['CIERRE_DIALOGO_IA', N.CIERRE_DIALOGO_IA]]) {
  if (/["“”«»]/.test(txt)) mal('B', `${nom} trae comillas: una frase escrita en una instrucción se copia`);
}
// Los ejemplos de esqueleto no pueden pedir más partes de las que caben.
{
  const tope = { corto: 4, normal: 6, largo: 8 };
  const por = { corto: 'ESQUELETOS_DIALOGO_CORTOS_IA', normal: 'ESQUELETOS_DIALOGO_IA', largo: 'ESQUELETOS_DIALOGO_LARGOS_IA' };
  for (const [banda, nom] of Object.entries(por))
    for (const e of N[nom]) {
      const partes = e.split('→').length;
      if (partes > tope[banda]) mal('B', `${nom}: ${partes} partes en banda ${banda} (tope ${tope[banda]}): «${e.slice(0, 60)}…»`);
    }
}

// ── C · los ejemplos ─────────────────────────────────────────────────
console.log('\n── C · los ejemplos ──');
const BANDAS = { corto: [3, 4, 2], normal: [5, 6, 3], largo: [7, 9, 3] };
const MIN_EJ = { corto: 8, normal: 8, largo: 6 };
// La variedad que importa no es el saludo (todos saludan con trato y momento
// del día) sino cómo entra el DATO, que es donde cada mensaje se distingue.
const entraElDato = t => (limpiar(t).split(/\n\s*\n/)[1] || '').split(/\s+/).slice(0, 3).join(' ').toLowerCase();
const formaSaludo = t => limpiar(t).split(/\s+/).slice(0, 2).join(' ').toLowerCase();
let totalEj = 0, conMiTrabajo = 0;
for (const [banda, [fmin, fmax, nb]] of Object.entries(BANDAS)) {
  const pool = N.EJEMPLOS_DIALOGO_IA[banda] || [];
  if (pool.length < MIN_EJ[banda]) mal('C', `${banda}: ${pool.length} ejemplos, mínimo ${MIN_EJ[banda]}`);
  const datos = new Set(pool.map(entraElDato)), saludos = new Set(pool.map(formaSaludo));
  if (datos.size < Math.ceil(pool.length * 0.6)) mal('C', `${banda}: solo ${datos.size} formas distintas de entrar al dato en ${pool.length} ejemplos`);
  if (saludos.size < 4) mal('C', `${banda}: solo ${saludos.size} formas de saludo distintas`);
  pool.forEach((e, i) => {
    totalEj++;
    const t = limpiar(e), id = `${banda}[${i}]`;
    if ((t.match(/\[monto\]/g) || []).length !== 1) mal('C', `${id}: debe traer [monto] exactamente una vez`);
    if ((t.match(/ de \[monto\]/g) || []).length !== 1) mal('C', `${id}: el monto debe ir SIEMPRE como « de [monto]» (de ahí se deriva la versión sin cifra)`);
    for (const x of ['Ubaldo', 'Controla Mx', 'Banco Azteca'])
      if (!t.includes(x)) mal('C', `${id}: le falta «${x}» — la identificación va en todos`);
    if (!/^(?:Buen(?:[oa]s)? (?:d[ií]as?|tardes?)|Qué tal|Señor|Señorita)/.test(t)) mal('C', `${id}: no abre con saludo + trato`);
    if (!/(señor|señorita)\s+[A-ZÁÉÍÓÚ]/i.test(t.split('\n')[0])) mal('C', `${id}: el saludo no lleva trato y nombre`);
    const nf = frases(t);
    if (nf < fmin || nf > fmax) mal('C', `${id}: ${nf} frases, la banda ${banda} pide ${fmin}-${fmax}`);
    if (bloques(e) !== nb) mal('C', `${id}: ${bloques(e)} bloques, la banda ${banda} pide ${nb}`);
    if (/\b(plan de pago|descuento|liquidaci[oó]n|reestructura|quita|condonaci[oó]n|%)/i.test(t)) mal('C', `${id}: nombra una salida concreta`);
    if (/\b\d+\s+semanas?|\bsemanas? de atraso|\bd[ií]as? de atraso/i.test(t)) mal('C', `${id}: cuenta el atraso`);
    if (/\b(visita|pasar[eé]|paso hoy|a qu[eé] hora)\b/i.test(t)) mal('C', `${id}: agenda o habla de visita`);
    if (/mi (trabajo|labor) es/i.test(t)) conMiTrabajo++;
    // La versión SIN cifra
    const sin = limpiar(N.elegirEjemploDialogoIA({ banda, conCifra: false, azar: () => i / pool.length + 1e-9 }));
    if (/\[monto\]|\$\s?\d/.test(sin)) mal('C', `${id}: la versión sin cifra conserva el monto`);
    if (/atraso\s*[.,;]\s*(?:[a-z]|$)/.test(sin) === false && /atraso de\s*[.,]/.test(sin)) mal('C', `${id}: la versión sin cifra queda con un hueco`);
    // El guardrail, con y sin cifra
    for (const conCifra of [true, false]) {
      const texto = conCifra ? conDatos(e) : conDatos(e).replace(/ de \$2,056/g, '');
      const r = G.validarSalidaIA(texto, { contexto: 'mensajes', situacion: 'dialogo',
        permitirCifras: conCifra, cifrasEsperadas: conCifra ? [2056, 3] : [] });
      const f = (r.resultados || []).filter(x => !x.pasa);
      if (f.length) mal('C', `${id} (${conCifra ? 'con' : 'sin'} cifra) no pasa el guardrail: ${f.map(x => x.id + ': ' + (x.detalle || '')).join(' · ').slice(0, 110)}`);
    }
  });
}
if (conMiTrabajo > 3) mal('C', `«mi trabajo es» aparece en ${conMiTrabajo} ejemplos: sería una plantilla, no un registro (máximo 3)`);
if (fallos === 0 || true) bien(`${totalEj} ejemplos revisados · «mi trabajo es» en ${conMiTrabajo}`);

// ── D · el relajo es EXACTO ──────────────────────────────────────────
console.log('\n── D · el relajo del guardrail es exacto ──');
{
  const base = 'Buenas tardes señor Rafael, le escribe Ubaldo de Controla Mx por parte de Banco Azteca.\n\nEn mi reporte tengo un atraso de $2,056. ';
  const casos = [
    ['mi trabajo es',       'Como gestor, mi trabajo es conocer su situación, ¿me cuenta qué pasó?', { sinSit: true,  conSit: false }],
    ['mi labor es',         'Mi labor es entender su caso, ¿me platica qué pasó?',                   { sinSit: true,  conSit: false }],
    ['quedo a sus órdenes', 'Quedo a sus órdenes, ¿me cuenta qué pasó?',                             { sinSit: true,  conSit: true  }],
    ['estoy para ayudarle', 'Estoy para ayudarle, ¿me cuenta qué pasó?',                             { sinSit: true,  conSit: true  }],
  ];
  for (const [nombre, cola, esperado] of casos) {
    const v = sit => G.validarSalidaIA(base + cola, { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [2056], situacion: sit });
    const marcaSin = v(undefined).resultados.some(x => x.id === 'muletillas' && !x.pasa);
    const marcaCon = v('dialogo').resultados.some(x => x.id === 'muletillas' && !x.pasa);
    const marcaOtra = v('visita').resultados.some(x => x.id === 'muletillas' && !x.pasa);
    if (marcaSin !== esperado.sinSit) mal('D', `«${nombre}» sin situación: ${marcaSin ? 'marcada' : 'permitida'}, debía estar ${esperado.sinSit ? 'marcada' : 'permitida'}`);
    if (marcaOtra !== esperado.sinSit) mal('D', `«${nombre}» en 'visita': el relajo se escapó a otra situación`);
    if (marcaCon !== esperado.conSit) mal('D', `«${nombre}» en 'dialogo': ${marcaCon ? 'marcada' : 'permitida'}, debía estar ${esperado.conSit ? 'marcada' : 'permitida'}`);
  }
  // El cierre reconoce las peticiones de esta situación.
  for (const p of N.PETICIONES_DIALOGO_IA) {
    const verbo = (p.match(/^(?:Pídele que te|Pregúntale|Invítalo a)\s+(\w+)/i) || [])[1];
    void verbo;
  }
  const cierres = ['Platíqueme cómo va todo.', 'Cuénteme con confianza qué pasó.', 'Hágame saber cómo está su caso.', 'Me gustaría saber qué pasó con sus pagos.', 'Le escribo para entender qué pasó.'];
  for (const c of cierres) {
    const r = G.validarSalidaIA(base + c, { contexto: 'mensajes', permitirCifras: true, cifrasEsperadas: [2056], situacion: 'dialogo' });
    if (r.resultados.some(x => x.id === 'cierre' && !x.pasa)) mal('D', `vCierre no reconoce como petición: «${c}»`);
  }
  if (fallos === 0) bien('«mi trabajo es» solo pasa en dialogo · las demás muletillas siguen marcadas · el cierre reconoce las peticiones nuevas');
}

// ── E/F/G · el prompt armado ─────────────────────────────────────────
console.log('\n── E/F/G · el prompt armado, en todas las combinaciones de chips ──');
const CLIENTE = { nombre: 'Kenia Judith Ruvalcaba Hernández', numCliente: '#01-01-09305-1774743', diaPago: 'Martes',
  cuotaSemanal: 350, numeroPagos: 40, pagosRealizados: 26, tipo: 'convenio' };
const armar = c => armarCobranza({
  cliente: { ...CLIENTE, ...(c.sinCuenta ? { numCliente: '' } : {}) },
  opciones: { variante: c.variante, etapa: 'dialogo', objetivo: 'salida', tono: c.tono, extension: c.ext, solucion: c.solucion,
    lineas: 0, incluirMonto: c.monto > 0, montoManual: c.monto, atraso: c.monto ? 12 : 0, perfil: c.perfil,
    montoPropuesto: c.sugerido ? 900 : 0, oferta: c.oferta, contexto: '', nombreGestor: 'Ángel', firmaTel: 'Tel. 834',
    telefono: '834', horaLimite: '', sinCuenta: !!c.sinCuenta },
  memoria: { misMensajes: c.mis },
});
const PROHIBIDO_EN_PROMPT = [
  [/\[LO QUE DESAMARRA EL MENSAJE\]/, 'el cierre amarrado exige la cantidad de HOY'],
  [/PROHIBIDO nombrar ofertas, descuentos, salidas/, 'el bloque de intercambio prohíbe lo que esta situación permite'],
  [/SIN BLOQUE DEL PAX NO HAY SALIDA/, 'la viñeta de la LEY que prohíbe hablar de opciones'],
  [/UN SOLO PÁRRAFO/, 'la cadencia de un solo párrafo'],
  [/Alternativa que puedes ofrecer/, 'la alternativa del chip «Alternativa a ofrecer»'],
  [/\[OFERTA AUTORIZADA POR PAX\]/, 'el bloque de la oferta del PAX'],
  [/pago_a_proponer/, 'el pago sugerido'],
  [/Movimiento:|La palanca con la que lo mueves|Las palancas con las que lo mueves|Y esto es lo que el cliente GANA/, 'palancas o beneficios que empujan a pagar'],
  [/Y para persuadirlo te apoyas/, 'la costura de persuasión'],
  [/dias_de_atraso|días de atraso: \d/, 'los días de atraso no van (el dato es el monto)'],
  [/a qué hora puede pasar|hora aproximada a la que lo encuentras|Pregúntale si considera posible realizar/, 'una petición de cobro de hoy'],
];
const OBLIGADO_EN_PROMPT = [
  [/Escribes como el gestor que quiere entender a esta persona/, 'la [VOZ] de esta situación'],
  [/\[LO QUE ABRE LA CONVERSACIÓN\]/, 'el cierre de esta situación'],
  [/ESTE MENSAJE NO COMUNICA OFERTAS/, 'la viñeta de la LEY sobre opciones en general'],
  [/Hoy el gestor le escribe a este cliente para ABRIR LA CONVERSACIÓN/, 'la premisa de la situación'],
  [/Y lo que pones por delante es/, 'la costura del ángulo'],
  [/Una sola salvedad: puedes decir, en positivo/, 'la salvedad de [SIN CONSECUENCIAS]'],
];
const CADENCIAS = { corto: [/DOS BLOQUES/, /De tres a cuatro frases/], normal: [/TRES BLOQUES/, /De cinco a seis frases/], detallado: [/TRES BLOQUES/, /De siete a nueve frases/] };
const BANDA_DE = { corto: 'corto', normal: 'normal', detallado: 'largo', largo: 'largo' };

let prompts = 0, rotos = 0;
const vistos = { ap: new Set(), id: new Set(), pet: new Set(), ang: new Set(), cie: new Set(), esq: {}, ej: {} };
const quitaCola = s => s.replace(/\.$/, '');
const angulos = N.ANGULOS_DIALOGO_IA.map(a => a.replace(/^Apóyate sobre todo en\s*/i, ''));
const cierres = N.CIERRES_ESTILO_DIALOGO_IA.map(c => c.replace(/^formula el cierre\s*/i, ''));

for (const variante of ['ficha', 'libre'])
for (const tono of ['suave', 'media', 'alta'])
for (const ext of ['corto', 'normal', 'detallado'])
for (const monto of [0, 1800])
for (const perfil of ['buena', 'regular', 'batallozo', null])
for (const mis of ['', 'Le escribí antes: Buen día, le escribe Ubaldo de Controla Mx.'])
for (const [solucion, oferta, sugerido, sinCuenta] of [['auto', '', false, false], ['plan', '50% de descuento pagando $900', true, false], ['abono', '', false, true]]) {
  const c = { variante, tono, ext, monto, perfil, mis, solucion, oferta, sugerido, sinCuenta };
  const etiqueta = `${variante}/${tono}/${ext}/${monto ? 'monto' : 'sin'}/${perfil}/${mis ? 'previo' : 'primero'}/${solucion}${sinCuenta ? '/sinCuenta' : ''}`;
  for (let k = 0; k < 4; k++) {
    let r;
    try { r = armar(c); } catch (e) { mal('E', `${etiqueta} lanza: ${e.message}`); rotos++; continue; }
    prompts++;
    const p = r.systemPrompt;
    if (/undefined|NaN|\[object Object\]/.test(p)) { mal('E', `${etiqueta}: valor sin resolver`); rotos++; }
    for (const [rx, que] of PROHIBIDO_EN_PROMPT) if (rx.test(p) || (/pago_a_proponer|dias_de_atraso/.test(rx.source) && rx.test(r.userPrompt)))
      { mal('E', `${etiqueta}: el prompt lleva ${que}`); rotos++; }
    // La viñeta de la LEY sobre opciones vive en la rama CON cifra (así nace en leyMonto);
    // sin cifra el permiso lo dan la premisa y la [VOZ], que sí se exigen siempre.
    for (const [rx, que] of OBLIGADO_EN_PROMPT) if (!rx.test(p) && !(que.startsWith('la viñeta de la LEY') && !monto)) { mal('E', `${etiqueta}: falta ${que}`); rotos++; }
    for (const rx of CADENCIAS[ext]) if (!rx.test(p)) { mal('E', `${etiqueta}: la cadencia no corresponde a ${ext} (${rx})`); rotos++; }
    if (tono === 'alta' && !/Amable y profesional/.test(p)) { mal('E', `${etiqueta}: la presión Alta no se recortó a Media`); rotos++; }
    if (oferta && p.includes('50%')) { mal('E', `${etiqueta}: la oferta del PAX se coló al prompt`); rotos++; }
    // F · lo que llega
    const ej = (p.match(/\[ASÍ SUENA\][^\n]*\n("[^"]*")/) || [])[1] || '';
    const banda = BANDA_DE[ext];
    const esperados = N.EJEMPLOS_DIALOGO_IA[banda].map(e => limpiar(e));
    const eBase = ej.replace(/^"|"$/g, '');
    const idxEj = esperados.findIndex(e => {
      let t = e; if (!monto) t = t.replace(/ de \[monto\]/g, '');
      const sinNum = t.replace(/\s*\(\[número de cliente\]\)/g, '');
      return eBase === sinNum || eBase === t || eBase === sinNum.replace('Banco Azteca', 'Banco Azteca ([número de cliente])');
    });
    const ok = idxEj >= 0;
    if (!ok) { mal('F', `${etiqueta}: el ejemplo enseñado no es de la banda ${banda}: «${eBase.slice(0, 60)}…»`); rotos++; }
    else (vistos.ej[banda] ||= new Set()).add(idxEj);
    if (monto && !/\[monto\]/.test(eBase)) { mal('F', `${etiqueta}: con cifra el ejemplo no lleva [monto]`); rotos++; }
    if (!monto && /\[monto\]/.test(eBase)) { mal('F', `${etiqueta}: sin cifra el ejemplo lleva [monto]`); rotos++; }
    // G · número de cuenta
    const pideNumero = !mis && !sinCuenta;
    const tieneNum = /\[número de cliente\]/.test(eBase);
    if (pideNumero !== tieneNum) { mal('G', `${etiqueta}: ${pideNumero ? 'la LEY pide el número y el ejemplo no lo lleva' : 'la LEY no lo pide y el ejemplo lo lleva'}`); rotos++; }
    for (const a of N.APERTURAS_DIALOGO_IA) if (p.includes(a)) vistos.ap.add(a);
    for (const a of N.FORMAS_IDENT_DIALOGO_IA) if (p.includes(a)) vistos.id.add(a);
    for (const a of N.PETICIONES_DIALOGO_IA) if (p.includes(quitaCola(a))) vistos.pet.add(a);
    for (const a of angulos) if (p.includes(a)) vistos.ang.add(a);
    for (const a of cierres) if (p.includes(a)) vistos.cie.add(a);
    const nomEsq = ext === 'corto' ? 'ESQUELETOS_DIALOGO_CORTOS_IA' : ext === 'detallado' ? 'ESQUELETOS_DIALOGO_LARGOS_IA' : 'ESQUELETOS_DIALOGO_IA';
    for (const e of N[nomEsq]) if (p.includes(e)) (vistos.esq[nomEsq] ||= new Set()).add(e);
  }
  if (rotos > 40) { console.log('  … demasiados fallos, se corta el barrido'); break; }
}
if (!rotos) bien(`${prompts} prompts armados: llevan lo de esta situación y nada de lo que la contradice`);

console.log('\n── F · cada pool llega al prompt ──');
const REPARTO = [
  ['APERTURAS_DIALOGO_IA', vistos.ap, N.APERTURAS_DIALOGO_IA.length],
  ['FORMAS_IDENT_DIALOGO_IA', vistos.id, N.FORMAS_IDENT_DIALOGO_IA.length],
  ['PETICIONES_DIALOGO_IA', vistos.pet, N.PETICIONES_DIALOGO_IA.length],
  ['ANGULOS_DIALOGO_IA', vistos.ang, N.ANGULOS_DIALOGO_IA.length],
  ['CIERRES_ESTILO_DIALOGO_IA', vistos.cie, N.CIERRES_ESTILO_DIALOGO_IA.length],
];
for (const [nom, set, total] of REPARTO) {
  if (set.size < total) mal('F', `${nom}: solo ${set.size} de ${total} entradas llegaron al prompt en ${prompts} tiradas`);
  else bien(`${nom} — ${set.size} de ${total} llegan`);
}
for (const [nom, set] of Object.entries(vistos.esq)) {
  if (set.size < N[nom].length) mal('F', `${nom}: solo ${set.size} de ${N[nom].length} esqueletos llegaron`);
  else bien(`${nom} — ${set.size} de ${N[nom].length} llegan`);
}
for (const [banda, set] of Object.entries(vistos.ej)) {
  const total = N.EJEMPLOS_DIALOGO_IA[banda].length;
  if (set.size < total) mal('F', `ejemplos ${banda}: solo ${set.size} de ${total} se enseñaron`);
  else bien(`ejemplos ${banda} — ${set.size} de ${total} se enseñan`);
}

// ── H · las otras situaciones no se contagian ────────────────────────
console.log('\n── H · las otras situaciones ──');
{
  let contagio = 0;
  for (const etapa of ['visita', 'seguimiento', 'notificacion'])
    for (let i = 0; i < 20; i++) {
      const r = armarCobranza({ cliente: CLIENTE, opciones: { variante: 'ficha', etapa, tono: 'media', extension: 'normal', solucion: 'auto',
        lineas: 0, incluirMonto: true, montoManual: 1800, atraso: 12, perfil: 'regular', contexto: '', nombreGestor: 'Ángel',
        firmaTel: 'Tel. 834', telefono: '834', horaLimite: '' }, memoria: {} });
      if (/ABRIR LA CONVERSACIÓN|\[LO QUE ABRE LA CONVERSACIÓN\]|Escribes como el gestor que quiere entender|ESTE MENSAJE NO COMUNICA OFERTAS|Y lo que pones por delante es/.test(r.systemPrompt)) contagio++;
    }
  if (contagio) mal('H', `${contagio} prompts de visita/seguimiento/notificación llevan texto de «Saber qué pasó»`);
  else bien('60 prompts de visita, seguimiento y notificación: ni una línea de esta situación');
}

// ── I · el número libre tampoco manda los días (v421) ────────────────
// El número libre de la hoja no pasa por armarCobranza sino por libreIA
// (ia-entrada.js), el mismo en el teléfono y en el servidor. Hasta la v420
// ahí faltaba `sinDias` y «Saber qué pasó» salía con dias_de_atraso, al
// revés que en la ficha. El control: en «Visita hoy» los días SÍ van.
console.log('\n── I · el número libre (libreIA) ──');
{
  const EN = await import(url('www/ia-entrada.js'));
  const reloj = EN.relojEnZonaIA(Date.UTC(2026, 8, 29, 18, 0), 'America/Monterrey');
  const libre = (escena, dias, presion, extension, monto) => EN.libreIA({
    hoja: { nombre: 'Kenia Judith', telefono: '8341600611', detalle: '', lineas: '', monto, dias, cuenta: '', oferta: '',
            escena, resultado: 'salida', presion, relacion: 'deudor', solucion: 'auto', extension },
    gestor: { nombre: 'Ángel', telControlaMx: '8341112222', telGestor: '' }, reloj, leer: () => null });
  let conDias = 0, sinControl = 0, n = 0;
  for (const dias of ['12', '45'])
    for (const presion of ['suave', 'media', 'alta'])
      for (const extension of ['corto', 'normal', 'detallado'])
        for (const monto of ['', '1800']) {
          n++;
          if (/dias_de_atraso/.test(libre('dialogo', dias, presion, extension, monto).userPrompt)) conDias++;
          if (!/dias_de_atraso/.test(libre('visita', dias, presion, extension, monto).userPrompt)) sinControl++;
        }
  if (conDias) mal('I', `${conDias} de ${n} prompts del número libre en «Saber qué pasó» llevan dias_de_atraso`);
  else bien(`${n} prompts del número libre en «Saber qué pasó»: sin días de atraso, como la ficha`);
  if (sinControl) mal('I', `control: ${sinControl} de ${n} prompts del número libre en «Visita hoy» NO llevan los días capturados`);
  else bien(`control: en «Visita hoy» los ${n} llevan los días capturados`);
}

console.log(`\n════ PROBLEMAS: ${fallos} ════`);
process.exit(fallos ? 1 : 0);
