#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// recado-varia.mjs — ¿el recado a una referencia sale distinto?
//
// POR QUÉ EXISTE. Esto se reportó desde la calle —«son idénticos o casi
// idénticos»— y NINGUNA herramienta de la batería lo veía:
//
//   · variedad-real.mjs mide los seis generadores del DEUDOR. El recado
//     sale por una puerta temprana de construirSystemPromptV2IA, antes
//     de todo lo que esa herramienta recorre, así que ni lo toca.
//   · invariantes.mjs sí prueba 540 recados, pero pregunta si FILTRAN
//     el asunto, no si se PARECEN entre sí. Los 540 podían ser el mismo
//     texto y pasaba igual.
//   · auditar-prompts.mjs audita pools declarados en tablas; los del
//     recado no estaban en ninguna.
//
// O sea que había tres redes y las tres miraban a otro lado. Medido en
// v326: 40 tiradas del mismo caso daban 18 prompts distintos y solo 2
// renglones de 54 se movían. Un prompt congelado al 96%.
//
// QUÉ MIDE, EN ESTE ORDEN:
//   A · calca — probabilidad de que dos tiradas seguidas vean lo mismo
//   B · memoria — si lo sorteado se gasta de verdad de una vuelta a otra
//   C · señales — qué reconoce el campo de detalles y qué no
//   D · fuga — que el texto de la nota NO viaje al prompt
//   E · limpieza — que ningún ejemplo ni directiva nombre el asunto
//
// La memoria (B) es la que importa más y la que más barato se rompe:
// basta con que el llamador guarde una lista vacía para que los pools
// queden puestos y muertos, sin que nada falle ni se note.
// ─────────────────────────────────────────────────────────────────────
import * as N from '../www/ia-nucleo.js';
import { nombreRefRevelaAsuntoIA } from '../www/ia-guardrail.js';

let problemas = 0;
const mal = (m) => { console.log('  ✗ ' + m); problemas++; };
const bien = (m) => console.log('  ✓ ' + m);

const BASE = {
  nombreGestor: 'Angel Rodriguez',
  firmaTelLinea: '833 123 4567',
  telContacto: '833 123 4567',
  nombreRef: 'Herlinda',
  bloqueContexto: '',
  bloqueMisMensajes: '',
  notaRecado: '',
  palancasGastadas: [],
};

/** Una serie como la vive la app: lo sorteado se gasta para la siguiente. */
function serie(n, extra) {
  const out = [];
  const palancas = [];
  let gastadas = [];
  for (let i = 0; i < n; i++) {
    out.push(N.construirPromptRecadoRefIA({ ...BASE, ...extra, palancasGastadas: gastadas }));
    gastadas = N.construirPromptRecadoRefIA.ultimasPalancas || [];
    palancas.push(gastadas);
  }
  return { prompts: out, palancas };
}

// ── A · CALCA ───────────────────────────────────────────────────────
// sum(p²) sobre los prompts completos. No es «cuántos hay»: es qué tan
// seguido dos tiradas caen en lo mismo, que es lo que se nota al leer
// dos recados seguidos.
console.log('\n── A · calca del mismo recado, tirado en serie ──');
const CASOS = [
  ['con nombre de referencia', {}],
  ['sin nombre de referencia', { nombreRef: '' }],
  ['segundo contacto', { bloqueMisMensajes: 'algo' }],
  ['con nota: ella no contestó', { notaRecado: 'no me ha contestado ella' }],
  ['con nota: ya no la trata', { notaRecado: 'ya no la trata' }],
];
for (const [etiqueta, extra] of CASOS) {
  const { prompts } = serie(60, extra);
  const cuenta = {};
  prompts.forEach(p => { cuenta[p] = (cuenta[p] || 0) + 1; });
  const calca = Object.values(cuenta).reduce((a, c) => a + (c / prompts.length) ** 2, 0);
  const L = prompts.map(p => p.split('\n'));
  const alto = Math.max(...L.map(l => l.length));
  let moviles = 0;
  for (let i = 0; i < alto; i++) if (new Set(L.map(l => l[i] ?? '')).size > 1) moviles++;
  const linea = `${etiqueta.padEnd(28)} distintos ${String(new Set(prompts).size).padStart(3)}/60 · `
              + `renglones móviles ${String(moviles).padStart(2)}/${alto} · calca ${(calca * 100).toFixed(1)}%`;
  // 10% es el umbral: por encima, uno de cada diez pares seguidos se ve
  // igual, y eso desde la calle se lee como «siempre el mismo».
  if (calca > 0.10 || moviles < 4) mal(linea); else bien(linea);
}

// ── B · LA MEMORIA SE GASTA ─────────────────────────────────────────
// El fallo que traía v326: los pools puestos y `ultimasPalancas` en
// vacío, así que el filtro no filtraba nunca. No rompe nada, no avisa,
// y deja la variedad exactamente donde estaba.
console.log('\n── B · lo sorteado se gasta de una vuelta a la siguiente ──');
const { palancas } = serie(200, {});
if (!palancas[0] || !palancas[0].length) {
  mal('el constructor no publica lo sorteado: la memoria es letra muerta');
} else {
  bien(`se publican ${palancas[0].length} piezas por tirada`);
  const dims = palancas[0].length;
  for (let d = 0; d < dims; d++) {
    let repes = 0;
    for (let i = 1; i < palancas.length; i++) if (palancas[i][d] === palancas[i - 1][d]) repes++;
    const pct = (repes / (palancas.length - 1) * 100).toFixed(1);
    const txt = `pieza ${d + 1}: repetida en tirada consecutiva ${repes}/${palancas.length - 1} (${pct}%)`;
    if (repes > 0) mal(txt + ' — el filtro no la está excluyendo'); else bien(txt);
  }
}

// ── C · SEÑALES DEL CAMPO DE DETALLES ───────────────────────────────
// Cada renglón es algo que el gestor teclea de pie. Lo que no se
// reconoce NO es un fallo: es lo que la línea de diagnóstico tiene que
// decir en pantalla, para que teclear algo que no cambia nada deje de
// ser un silencio.
console.log('\n── C · qué reconoce el campo de detalles ──');
const ESPERADO = [
  ['no me ha contestado ella',              'ella-no-contesto'],
  ['ya le mande 2 recados y sin respuesta', 'ella-no-contesto'],
  ['el cliente no contesta',                'cliente-no-contesta'],
  ['lleva 3 sin abrir',                     'cliente-no-contesta'],
  ['dijo que si le avisa',                  'quedo-de-avisarle'],
  ['quedo de decirle',                      'quedo-de-avisarle'],
  ['ya no la trata',                        'no-la-trata'],
  ['no tiene contacto con el',              'no-la-trata'],
  ['numero equivocado',                     'no-la-trata'],
  ['su telefono sale apagado',              'telefono-muerto'],
  ['manda a buzon',                         'telefono-muerto'],
];
for (const [nota, esp] of ESPERADO) {
  const r = N.leerNotaRecadoIA(nota);
  if (!r.senales.includes(esp)) mal(`«${nota}» → ${r.senales.join(',') || 'nada'} (se esperaba ${esp})`);
}
if (!problemas) bien(`${ESPERADO.length} formas reales reconocidas`);

// El freno es aparte: no es un matiz del mensaje, es que no hay mensaje.
console.log('\n── C2 · el freno ──');
for (const nota of ['se molesto y dijo que no le escriba', 'pidio que no la vuelva a molestar',
                    'me mando a volar']) {
  const r = N.leerNotaRecadoIA(nota);
  if (!r.freno) mal(`«${nota}» NO frena el recado`);
}
if (N.leerNotaRecadoIA('no contesta').freno) mal('un caso normal está frenando el recado');
bien('frena con quien pidió que no le escriban, y solo con eso');

// El modo cierre tiene que QUITAR el favor, no prohibirlo encima.
console.log('\n── C3 · el modo cierre quita el favor, no lo prohíbe encima ──');
const pCierre = N.construirPromptRecadoRefIA({ ...BASE, notaRecado: 'ya no la trata' });
const pFavor  = N.construirPromptRecadoRefIA({ ...BASE, notaRecado: '' });
if (!/NO pides nada/.test(pCierre)) mal('el modo cierre no cambió el ENCARGO');
else if (/le pida que se comunique contigo/.test(pCierre)) mal('el modo cierre sigue pidiendo el favor: dos órdenes peleándose');
else bien('el ENCARGO cambia de oficio, y la pieza del favor desaparece');
if (!/le pida que se comunique contigo/.test(pFavor)) mal('el modo normal perdió el favor');

// ── D · EL TEXTO DE LA NOTA NO VIAJA ────────────────────────────────
// Es la diferencia con el campo del deudor y es deliberada: allá la
// nota entra aislada y se parafrasea; aquí no entra ni una palabra.
console.log('\n── D · el texto crudo de la nota no llega al prompt ──');
const SUCIAS = [
  'debe 3 semanas y no contesta',
  'ya fui a su casa el martes, no abrieron',
  'su credito de 8500 pesos, la referencia es la hermana',
];
let fugas = 0;
for (const nota of SUCIAS) {
  const p = N.construirPromptRecadoRefIA({ ...BASE, notaRecado: nota });
  // Se buscan trozos de 4+ palabras de la nota dentro del prompt.
  const pal = nota.split(/\s+/);
  for (let i = 0; i + 4 <= pal.length; i++) {
    const trozo = pal.slice(i, i + 4).join(' ');
    if (p.toLowerCase().includes(trozo.toLowerCase())) { mal(`fuga: «${trozo}»`); fugas++; }
  }
}
if (!fugas) bien(`${SUCIAS.length} notas sucias, ni un trozo en el prompt`);

// ── E · LIMPIEZA DE POOLS Y DIRECTIVAS ──────────────────────────────
// Los ejemplos son lo que el modelo COPIA. Se juzgan con la misma
// puerta con la que el guardrail juzgará después el mensaje: lo que
// allá sería fuga, aquí no puede ni estar puesto.
console.log('\n── E · ejemplos y directivas, limpios ──');
let sucios = 0;
N.EJEMPLOS_RECADO_IA.forEach((e, i) => {
  const hit = nombreRefRevelaAsuntoIA(e);
  if (hit) { mal(`EJEMPLOS_RECADO_IA[${i}] nombra el asunto: «${hit}»`); sucios++; }
});
const POOLS = {
  ANGULOS_RECADO_IA: N.ANGULOS_RECADO_IA,
  ESQUELETOS_RECADO_IA: N.ESQUELETOS_RECADO_IA,
  CIERRES_RECADO_IA: N.CIERRES_RECADO_IA,
  LARGOS_RECADO_IA: N.LARGOS_RECADO_IA,
};
// Una instrucción con la frase escrita deja de describir un movimiento:
// el modelo la copia tal cual. Es la lección más cara de este proyecto.
for (const [k, v] of Object.entries(POOLS))
  v.forEach((x, i) => { if (/["“”«»]/.test(x)) { mal(`${k}[${i}] dicta texto entrecomillado`); sucios++; } });
for (const nota of ['no contesta ella', 'dijo que le avisa', 'ya no la trata', 'telefono apagado']) {
  const b = N.leerNotaRecadoIA(nota).bloque;
  if (/["“”«»]/.test(b)) { mal(`la directiva de «${nota}» dicta texto entrecomillado`); sucios++; }
}
if (!sucios) bien(`${N.EJEMPLOS_RECADO_IA.length} ejemplos y ${Object.keys(POOLS).length} pools, sin fuga ni frase dictada`);

// ── F · TAMAÑO DE LOS POOLS ─────────────────────────────────────────
console.log('\n── F · de qué está hecha la variedad ──');
console.log(`      ángulos ${N.ANGULOS_RECADO_IA.length} · esqueletos ${N.ESQUELETOS_RECADO_IA.length} · `
          + `cierres ${N.CIERRES_RECADO_IA.length} · largos ${N.LARGOS_RECADO_IA.length} · `
          + `ejemplos ${N.EJEMPLOS_RECADO_IA.length}`);
const combos = N.ANGULOS_RECADO_IA.length * N.ESQUELETOS_RECADO_IA.length
             * N.CIERRES_RECADO_IA.length * new Set(N.LARGOS_RECADO_IA).size
             * N.EJEMPLOS_RECADO_IA.length;
console.log(`      combinaciones distintas: ${combos.toLocaleString('es-MX')}`);

console.log(`\n════ PROBLEMAS: ${problemas} ════\n`);
process.exit(problemas ? 1 : 0);
