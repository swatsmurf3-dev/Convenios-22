// ═══════════════════════════════════════════════════════════════════
// cifra-del-mensaje.mjs — que el mensaje lleve UNA cifra de dinero y
// que ninguna instruccion contradiga cual es
//
// POR QUE EXISTE. Con el pago sugerido (v359) la cifra cambia de oficio:
// deja de ser informacion sobre el atraso y pasa a ser la cantidad que
// se pide. Eso choca de frente con dos cosas que el prompt ya decia:
//
//   1. La [LEY] de montos ordenaba «NUNCA le pongas cifra a lo que el va
//      a dar». Se sustituye la rama entera, no se le añaden excepciones.
//   2. La palanca 'a_su_medida' metia «la cantidad la pone el» en el 12%
//      de los prompts medidos. Una prohibicion abstracta pierde siempre
//      contra una instruccion concreta que dice lo contrario, asi que no
//      basta con prohibirlo arriba: hay que quitar la fuente.
//
// Ninguna de las dos se veia leyendo el codigo. Se vieron generando
// trescientos prompts y contando. Esto lo repite en cada entrega.
//
// SECCION E es de otra familia y esta aqui porque el fallo salio de esta
// misma sesion: un `export` puede quedar separado de su constante por un
// comentario, seguir compilando, y dejar de exportar. Ver su cabecera.
// ═══════════════════════════════════════════════════════════════════

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = process.argv[2] || '.';
const N = await import(join(process.cwd(), RAIZ, 'www/ia-nucleo.js'));

let problemas = 0;
const fallo = (seccion, txt) => { problemas++; console.log(`  X  [${seccion}] ${txt}`); };
const bien  = (txt) => console.log(`  OK  ${txt}`);

// Lo que le devuelve la cantidad al cliente. Misma idea que
// RX_CEDE_CANTIDAD_IA en ia-nucleo.js, escrita aparte A PROPOSITO: si se
// importara la del codigo, un agujero en esa expresion se copiaria aqui
// y la prueba pasaria por el mismo motivo por el que falla la app.
//
// La primera version de esta lista solo tenia las tres frases obvias, y
// dejaba pasar dos palancas de peso alto —'compromiso' y 'facilidad'—
// que ceden la cantidad con otras palabras. Se encontraron leyendo los
// pools a mano, no con esta expresion. Si mañana entra una frase nueva,
// va a pasar lo mismo: esto reduce el problema, no lo cierra.
const CEDE = /la cantidad la (determina|decide|pone)|no (se )?requiere cubrir la totalidad|con qu[eé] cantidad|el tamaño lo decide|el monto lo decide|[eé]l diga una cantidad|su propia cifra|no necesita el completo|recibes el parcial|no trae completo|lo que pueda dar|la cantidad que abone/i;

const CLIENTE = {
  nombre: 'Kenia Judith Ruvalcaba Hernández',
  numCliente: '#01-01-08624-0077643',
  diaPago: 'Martes', cuotaSemanal: 420, numeroPagos: 26,
  pagosRealizados: 9, tipo: 'convenio'
};

function prompt(montoPropuesto, etapa, tono = 'media', extension = 'normal') {
  const arb = N.resolverSituacionV2({ etapa, objetivo: 'hoy', tono });
  const ext = N.EXTENSIONES_IA.find(e => e.v === extension) || N.EXTENSIONES_IA[0];
  return N.construirSystemPromptV2IA({
    etapaObj: N.SITUACIONES_UNIFICADAS_V2.find(x => x.v === etapa),
    tonoObj:  N.PRESIONES_V2.find(x => x.v === tono),
    solucionObj: N.SOLUCIONES_IA.find(x => x.v === 'auto'),
    extensionInstr: ext.instr,
    horaLimiteLinea: '', nombreGestor: 'Angel Ubaldo', firmaTelLinea: '834 000 0000',
    incluirMonto: true, perfilPago: 'regular',
    bloqueConsecuencias: '', bloqueAvance: '', bloqueNoRepetir: '',
    bloqueVariedad: '', bloqueMisMensajes: '', bloqueContexto: '',
    bloqueAcuerdo: '', oferta: '', cierreInstr: (arb.cierre || ''),
    esLargo: extension === 'detallado' || extension === 'largo',
    relacion: 'deudor', sinCuenta: false, palancasGastadas: [], montoPropuesto
  });
}

// ── A · Con propuesta, NADA le devuelve la cantidad al cliente ───────
// 300 tiradas por combinacion y no 10: las palancas se sortean, y la que
// contradecia salia en 1 de cada 8. Con diez tiradas esto habria pasado.
console.log('\n-- A · instrucciones que contradicen la cifra pedida --');
{
  const combos = [];
  for (const etapa of ['visita', 'seguimiento'])
    for (const tono of ['suave', 'media', 'alta'])
      for (const ext of ['corto', 'normal', 'detallado'])
        combos.push([etapa, tono, ext]);
  let fugas = 0;
  const vistas = new Set();
  for (const [etapa, tono, ext] of combos) {
    for (let i = 0; i < 60; i++) {
      for (const linea of prompt(860, etapa, tono, ext).split('\n')) {
        if (CEDE.test(linea)) { fugas++; vistas.add(linea.trim().slice(0, 100)); }
      }
    }
  }
  if (fugas) {
    fallo('A', `${fugas} lineas ceden la cantidad con pago sugerido puesto:`);
    [...vistas].slice(0, 6).forEach(l => console.log(`        ${l}`));
  } else {
    bien(`${combos.length * 60} prompts con propuesta · ninguna instruccion cede la cantidad`);
  }
}

// ── B · Sin propuesta el camino de siempre NO se toca ────────────────
// Es la mitad que se olvida. Un filtro que se pasa de listo y deja la
// postura de siempre sin sus palancas seria una regresion silenciosa:
// los mensajes seguirian saliendo, solo que peores.
//
// SE PRUEBA EL MECANISMO, NO EL PROMPT ENTERO. La primera version de
// esta seccion contaba lineas del prompt completo y NO cazaba su propio
// sabotaje: la [LEY] de montos normal ya dice \"la cantidad que abone la
// decide el\", asi que el contador nunca bajaba a cero por mucho que se
// rompiera el filtro de los pools. Una prueba que no falla cuando debe
// no es una prueba.
console.log('\n-- B · el sorteo de siempre sigue cediendo la cantidad --');
{
  const sortear = (fn, opts) => {
    const vistos = new Set();
    for (let i = 0; i < 400; i++)
      for (const x of fn(...opts)) if (CEDE.test(x.txt)) vistos.add(x.v);
    return vistos;
  };
  const pLibre = sortear(N.obtenerPersuasionIA, ['regular', 2, [], { montoAutorizado: false }]);
  const pVeto  = sortear(N.obtenerPersuasionIA, ['regular', 2, [], { montoAutorizado: false, cifraFijada: true }]);
  const bLibre = sortear(N.obtenerBeneficiosIA, [2, [], { montoAutorizado: false }]);
  const bVeto  = sortear(N.obtenerBeneficiosIA, [2, [], { montoAutorizado: false, cifraFijada: true }]);

  if (!pLibre.size) fallo('B', 'sin cifra fijada NINGUNA palanca cede la cantidad: el filtro se aplico de mas');
  else bien(`palancas que ceden sin cifra fijada: ${[...pLibre].join(', ')}`);
  if (pVeto.size) fallo('B', `con cifra fijada TODAVIA ceden: ${[...pVeto].join(', ')}`);
  else bien('con cifra fijada no cede ninguna palanca');

  if (!bLibre.size) fallo('B', 'sin cifra fijada NINGUN beneficio cede la cantidad: el filtro se aplico de mas');
  else bien(`beneficios que ceden sin cifra fijada: ${[...bLibre].join(', ')}`);
  if (bVeto.size) fallo('B', `con cifra fijada TODAVIA ceden: ${[...bVeto].join(', ')}`);
  else bien('con cifra fijada no cede ningun beneficio');

  // Y que el veto no deje a nadie mudo: una palanca sin movimientos sale
  // entera del sorteo, y eso reduce la variedad sin que se note.
  for (const [nombre, pool] of [['PERSUASION_IA', N.PERSUASION_IA], ['BENEFICIOS_IA', N.BENEFICIOS_IA]])
    for (const p of pool) {
      const quedan = (p.mov || []).filter(t => !CEDE.test(t)).length;
      if (!quedan) fallo('B', `${nombre}: '${p.v}' se queda SIN movimientos con cifra fijada`);
    }
  bien('ninguna entrada de los pools se queda sin movimientos');
}

// ── C · Una sola cifra de dinero en [DATOS_CLIENTE] ──────────────────
console.log('\n-- C · el bloque de datos lleva una sola cifra de dinero --');
{
  const conProp = N.construirBloqueDatosIA(CLIENTE, 420, 1696, '8341234567', 'Angel', true, 2, undefined, 860);
  const sinProp = N.construirBloqueDatosIA(CLIENTE, 420, 1696, '8341234567', 'Angel', true, 2, undefined, 0);
  const dineros = t => (t.match(/^(monto_en_atraso|cuota_semanal|pago_a_proponer):/gm) || []);
  const d1 = dineros(conProp), d2 = dineros(sinProp);
  if (d1.length !== 1) fallo('C', `con propuesta viajan ${d1.length} cifras de dinero: ${d1.join(' ')}`);
  else if (!/pago_a_proponer/.test(conProp)) fallo('C', 'con propuesta no viaja pago_a_proponer');
  else bien('con propuesta: solo pago_a_proponer');
  if (!/monto_en_atraso/.test(sinProp)) fallo('C', 'sin propuesta desaparecio monto_en_atraso');
  else bien(`sin propuesta: ${d2.join(' ')} (como siempre)`);
  // El apagado general manda sobre todo lo demas.
  const apagado = N.construirBloqueDatosIA(CLIENTE, 420, 1696, '834', 'Angel', false, 2, undefined, 860);
  if (/pago_a_proponer|monto_en_atraso|cuota_semanal/.test(apagado))
    fallo('C', 'con las cifras APAGADAS sigue viajando dinero');
  else bien('cifras apagadas: no viaja ninguna');
}

// ── D · La notificacion formal veta la cantidad fijada ───────────────
// El documento esta escrito entero —ejemplos incluidos— sobre que el
// importe lo determina el deudor. Un documento que FIJA cantidad es otra
// cosa legalmente distinta, y eso no se arregla con un filtro.
console.log('\n-- D · la notificacion formal no admite cantidad fijada --');
{
  if (N.propuestaPermitidaIA('notificacion')) fallo('D', 'propuestaPermitidaIA acepta la notificacion');
  else bien('propuestaPermitidaIA rechaza la notificacion');
  for (const e of ['visita', 'seguimiento'])
    if (!N.propuestaPermitidaIA(e)) fallo('D', `propuestaPermitidaIA rechaza '${e}', que si deberia admitirla`);
  const doc = prompt(860, 'notificacion');
  if (/pago_a_proponer/.test(doc)) fallo('D', 'la notificacion recibio la ley del pago sugerido');
  else bien('la notificacion sale con su ley de siempre');
}

// ── E · Ningun `export` separado de su declaracion ───────────────────
// EL FALLO REAL, de esta misma sesion. Se inserto un comentario entre
// `export` y `const PERSUASION_IA`, y el resultado fue:
//
//     export // comentario
//     const OTRA_COSA = ...;
//     const PERSUASION_IA = [ ... ];
//
// Compila. Node lo carga sin una queja. Y PERSUASION_IA dejo de estar
// exportada, asi que todas las herramientas que auditan pools se
// quedaron ciegas ante 42 textos sin decir absolutamente nada. Lo cazo
// contar cuantas cadenas exporta el modulo, por casualidad.
console.log('\n-- E · exports pegados a lo que exportan --');
{
  let sueltos = 0;
  for (const f of ['www/ia-nucleo.js', 'www/ia-nucleo-dir.js', 'www/ia-nucleo-neg.js',
                   'www/ia-mensajes.js', 'www/ia-guardrail.js', 'www/ia-campos.js']) {
    let txt;
    try { txt = readFileSync(join(RAIZ, f), 'utf8'); } catch { continue; }
    txt.split('\n').forEach((l, i) => {
      // `export` a final de linea, o seguido solo de un comentario.
      if (/^\s*export\s*(\/\/.*)?$/.test(l)) {
        sueltos++;
        fallo('E', `${f}:${i + 1} — 'export' sin nada detras: lo que sigue NO se exporta`);
      }
    });
  }
  if (!sueltos) bien('6 modulos · ningun export separado de su declaracion');
}

// ── F · EL MANDATO DE monto_en_atraso NO SE AHOGA EN PROHIBICIONES ───
// Encontrado el 9-sep sobre mensajes reales de Norma Elizabeth: 3 de 4
// mensajes omitieron la cifra del atraso por completo, aunque
// `construirBloqueDatosIA` SÍ la entregaba bien formada — el dato
// llegaba, y la instrucción de escribirlo se perdía entre otras cinco
// menciones de "cifra" en PROHIBIDO/NUNCA sobre temas distintos
// (preguntas fundidas, lo que él va a dar, ofertas del PAX). El modelo
// no distingue de cuál "cifra" habla cada veto tan bien como una
// persona: entre más veces ve la palabra junto a un PROHIBIDO ajeno,
// más fácil se le olvida que aquí sí va.
//
// Ninguno de los 31 validadores existentes lo veía: todos comprueban
// PRESENCIA de reglas, no la DENSIDAD de prohibiciones alrededor de una
// que manda. Se vigilan dos cosas: que el mandato exista, y que no
// queden prohibiciones de "cifra" ajenas al atraso.
// Guardia de REGRESIÓN, no barrido genérico: la primera versión buscaba
// cualquier renglón con "cifra" junto a PROHIBIDO/NUNCA, y eso también
// cazaba prosa legítima que solo usa "cifra" como referencia de lugar
// ("aparece siempre entre la cifra y la pregunta"). Aquí se comprueba
// contra las frases EXACTAS que causaron el problema real, no contra el
// patrón general — así sobrevive a que el resto del archivo cambie.
const FRASES_ROTAS = [
  /ni con cifra ni sin ella/i,
  /le pongas cifra a lo que [ée]l va a dar/i,
  /<cifra>/,
];
function contarFrasesRotas(txt) {
  return FRASES_ROTAS.filter(rx => rx.test(txt)).length;
}

console.log('\n-- F · el mandato de la cifra del atraso no se ahoga --');
{
  let sinMandato = 0, rotas = 0;
  for (const etapa of ['seguimiento', 'visita', 'notificacion']) {
    const p = prompt(0, etapa);
    if (!/ESA CIFRA VA ESCRITA EN EL MENSAJE|ESCR[IÍ]BELO en el mensaje/.test(p)) {
      sinMandato++; fallo('F', `${etapa}: no se encontró el mandato de escribir monto_en_atraso`);
    }
    const n = contarFrasesRotas(p);
    if (n) { rotas += n; fallo('F', `${etapa}: reapareció una frase que ahoga la cifra entre otras prohibiciones (${n})`); }
  }
  // Y en el archivo entero, no solo en lo que arma `prompt()`: las dos
  // copias de "Plan de pago, liquidación..." viven fuera de esta rama.
  const fuenteCompleta = ['www/ia-nucleo.js'].map(f => readFileSync(join(RAIZ, f), 'utf8')).join('\n');
  const rotasArchivo = contarFrasesRotas(fuenteCompleta);
  if (rotasArchivo) { rotas += rotasArchivo; fallo('F', `ia-nucleo.js: ${rotasArchivo} frase(s) rota(s) en el archivo completo`); }

  if (!sinMandato && !rotas)
    bien('3 etapas + archivo completo · mandato presente · ninguna de las 3 frases que diluían la cifra reapareció');

  // El mandato de arriba no sirve de nada si el dato nunca llega: que
  // construirBloqueDatosIA de verdad entregue el número.
  const datos = N.construirBloqueDatosIA(CLIENTE, 420, 1696, '8341234567', 'Angel Ubaldo', true, 2, undefined, 0);
  if (!/monto_en_atraso:\s*"[^"]*1,?696/.test(datos))
    fallo('F', 'construirBloqueDatosIA no entregó monto_en_atraso con el número esperado');
  else bien('construirBloqueDatosIA entrega monto_en_atraso con el número');

  if (process.argv.includes('--negativo')) {
    const roto = 'PROHIBIDO ofrecer nada — ni con cifra ni sin ella. Y nunca le pongas cifra a lo que él va a dar. Tampoco <cifra> suelta.';
    const n = contarFrasesRotas(roto);
    if (n === 3) console.log('  Prueba negativa OK: las 3 frases rotas fueron detectadas.');
    else console.log(`  !! PRUEBA NEGATIVA FALLIDA: se esperaban 3 hallazgos, hubo ${n}`);
  }
}

console.log(`\n════ PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
