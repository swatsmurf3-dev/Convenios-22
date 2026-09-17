#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// oferta-vs-chips.mjs — la oferta contra TODAS las combinaciones.
//
// Un bloque nuevo no se valida mirándolo: se valida armando el prompt
// con cada chip y buscando qué otra instrucción lo contradice. Esto
// recorre situación × objetivo × presión × extensión × alternativa ×
// relación × interruptor de cifras, en LAS TRES VARIANTES, y marca cada
// choque concreto.
//
// ── POR QUÉ ESTE ARCHIVO SE REESCRIBIÓ ENTERO (v310) ─────────────────
// La versión anterior decía «✓ ningún choque» y no era verdad. Cuatro de
// sus ocho revisiones buscaban cadenas que el prompt NO EMITE:
//
//   · `[ALTERNATIVA A OFRECER]`         — ese rótulo no existe en el prompt
//   · `Alternativa que puedes ofrecer:` — tampoco
//   · `SIN CIFRAS|ninguna cifra|…`      — el texto real es
//                                         «PROHIBIDA cualquier cifra monetaria»
//
// Una revisión que busca lo que no existe no encuentra nada nunca, y su
// silencio se lee igual que un aprobado. Es peor que no tener la
// revisión: la herramienta contesta que está limpio.
//
// DE AHÍ LA REGLA QUE MANDA AQUÍ: **cada sonda se comprueba viva antes
// de creerle**. Toda cadena que una revisión busque para decidir está
// declarada en SONDAS, y el arranque verifica que cada una aparezca al
// menos una vez en el corpus de prompts. Una sonda muerta se anuncia y
// tumba el resultado; no se queda callada dando verde.
// ─────────────────────────────────────────────────────────────────────
import { armarCobranza } from '../netlify/functions/armar-prompt.mjs';
import { validarSalidaIA } from '../www/ia-guardrail.js';

const C = { nombre:'RAFAEL CONTRERAS GONZALEZ', numCliente:'01-01-09305-1774743',
  cuotaSemanal:685, numeroPagos:52, pagosRealizados:9, fechaInicio:'2026-01-05',
  tipo:'convenio', diaPago:'Martes' };

// Con exhibiciones y fecha a propósito: son los dos datos que la línea
// legal manda NO definir, así que si la excepción del bloque no los
// nombra, el modelo recibe orden y contraorden sobre la misma cifra.
const OFERTA = 'Liq con desc por cierre. Total 8,420. Paga 5,100 en 3 exhibiciones. Se condonan 3,320. Vig 05/09.';

const EJES = {
  variante:  ['v2','ficha','libre'],
  etapa:     ['visita','seguimiento','notificacion'],
  objetivo:  ['hoy','salida'],
  tono:      ['suave','media','alta'],
  extension: ['corto','normal','detallado'],
  solucion:  ['auto','abono','plan','liquidacion','reestructura'],
  // Solo 'deudor': con 'referencia' el prompt es un recado y NO lleva
  // oferta del PAX a propósito. Meterlo aquí reportaba el 50% de
  // "la oferta no produce bloque" midiendo un motor que no es éste.
  // Las invariantes del recado viven en invariantes.mjs, sección N.
  relacion:  ['deudor'],
  monto:     [true,false],
};

const casos = [];
for (const variante of EJES.variante)
 for (const etapa of EJES.etapa) for (const objetivo of EJES.objetivo)
  for (const tono of EJES.tono) for (const extension of EJES.extension)
   for (const solucion of EJES.solucion) for (const relacion of EJES.relacion)
    for (const incluirMonto of EJES.monto)
     casos.push({ variante, etapa, objetivo, tono, extension, solucion, relacion, incluirMonto });

const armar = c => String(armarCobranza({ cliente: C, memoria: {},
  opciones: { perfil:'regular', oferta: OFERTA, montoManual:2056, atraso:3,
    nombreGestor:'Ubaldo', firmaTel:'8341600611', telefono:'8341600611', ...c } }).systemPrompt);

const prompts = casos.map(armar);

// ── LAS SONDAS ───────────────────────────────────────────────────────
// Cada una es una cadena que de verdad emite el prompt. Si alguna deja
// de aparecer —porque se reescribió el texto— la revisión que la usa se
// quedaría ciega, así que se comprueban todas antes de decidir nada.
const SONDAS = {
  bloque:        '[OFERTA AUTORIZADA POR PAX]',
  ancla:         'ocupa la parte',                        // sitio en conversación
  anclaDoc:      'ocupa el renglón',                      // sitio en documento
  corto:         'la oferta ES el mensaje',
  condicionada:  'la oferta va CONDICIONADA',
  unicaSalida:   'Esta es la ÚNICA salida que ofrece el mensaje',
  override:      'ESTE BLOQUE MANDA SOBRE CUALQUIER PROHIBICIÓN DE CIFRAS',
  noPegar:       'PROHIBIDO reproducir la nota',
  // La única prohibición de esta familia que SÍ puede convivir con el
  // bloque de oferta. Ver la nota larga debajo de DEBE_EXCEPTUAR.
  prohCifras:    'PROHIBIDA cualquier cifra monetaria',
};

// ── RETIRADO (v391): prohDefinir ────────────────────────────────────
// Investigado a fondo, no solo reescrito a ciegas. La sonda apuntaba a
// «no definas exhibiciones, montos, fechas ni porcentaje de
// descuento», que no lo dice ningún generador — sonda muerta. Antes de
// corregir el texto, se buscó de dónde salía de verdad: hay TRES frases
// vivas de esta familia (SOLUCIONES_IA 'plan' y 'liquidacion' en
// ficha/libre, OBJETIVOS_V2 'salida' en v2) — pero las tres viven
// dentro de `solucionObj.instr`, y ia-nucleo.js:4597 la condiciona a
// `!hayOferta`: CON oferta capturada —que es como este archivo arma
// los 1620 casos, siempre— esa instrucción no se emite nunca. El choque
// que esta revisión perseguía no puede ocurrir: no es un texto que la
// excepción del bloque deba nombrar, es una instrucción que el propio
// código ya apaga cuando hay oferta. Perseguir el texto exacto de las
// tres frases habría hecho que la sonda volviera a "vivir" sin vigilar
// nada real — el mismo fallo que este archivo existe para evitar.
//
// Lo que la excepción del bloque debe nombrar por cada prohibición que
// SÍ puede convivir con la oferta.
const DEBE_EXCEPTUAR = [
  ['prohCifras',  'PROHIBIDA cualquier cifra monetaria'],
];

const sondasMuertas = Object.entries(SONDAS)
  .filter(([, s]) => !prompts.some(p => p.includes(s)))
  .map(([k]) => k);

// El recorrido de verdad, no el ENCARGO entero: la palabra "oferta"
// aparece por otros motivos y contarla ahí daría verde de balde.
const recorrido = p => {
  const m = p.match(/(?:recorre estas partes[^:]*:|recorre este orden:)([^\n]*)/);
  return m ? m[1] : '';
};

const REVISIONES = [
  // 1 · el bloque tiene que llegar en TODAS las variantes. La anterior
  //     solo probaba 'v2', y 'ficha'/'libre' ya habían divergido antes
  //     en la decisión de extensión del árbitro.
  (p) => !p.includes(SONDAS.bloque)
    ? 'la oferta capturada no produce bloque' : '',
  // 2 · la oferta llega y ninguna parte del RECORRIDO la nombra.
  (p) => {
    if (!p.includes(SONDAS.bloque)) return '';
    const rec = recorrido(p);
    return (rec && !/\bsalida\b|\boferta\b|alternativa|se le ofrece/i.test(rec))
      ? 'la oferta no tiene parte propia en el recorrido' : '';
  },
  // 3 · el ancla que le dice dónde caer tiene que estar siempre.
  (p) => (p.includes(SONDAS.bloque)
          && !p.includes(SONDAS.ancla) && !p.includes(SONDAS.anclaDoc))
    ? 'la oferta llega sin ancla de sitio' : '',
  // 4 · en corto no puede ser el eje Y las siete partes a la vez.
  (p, c) => (c.extension === 'corto' && p.includes(SONDAS.bloque) && !p.includes(SONDAS.corto))
    ? 'oferta como eje y como dato de paso en extensión corta' : '',
  // 5 · "No sé si ya pagó" prohíbe dar el impago por hecho; la oferta
  //     entera tiene que venir condicionada o el mensaje se contradice.
  (p, c) => (c.etapa === 'seguimiento' && p.includes(SONDAS.bloque) && !p.includes(SONDAS.condicionada))
    ? 'oferta afirmativa dentro de una situación en condicional' : '',
  // 6 · nunca dos salidas a la vez: la genérica del chip y la del PAX.
  (p) => (p.includes(SONDAS.bloque) && !p.includes(SONDAS.unicaSalida))
    ? 'la oferta no declara ser la única salida del mensaje' : '',
  // 7 · el recorrido le cede la cantidad al cliente teniendo cifra
  //     autorizada. Son dos ofertas otra vez, metidas en el cierre.
  (p) => (p.includes(SONDAS.bloque)
          && /la cantidad la determina|no se requiere cubrir la totalidad|con qu[eé] cantidad|la cantidad la decide/i.test(recorrido(p)))
    ? 'el recorrido le cede la cantidad al cliente teniendo cifra autorizada' : '',
  // 8 · ORDEN Y CONTRAORDEN SOBRE LA MISMA CIFRA. Ésta es la clase de
  //     fallo que la versión anterior no veía: una prohibición de cifras
  //     viva en el prompt que la excepción del bloque no nombra. El
  //     modelo recibe las dos y elige — y lo que elige no se puede
  //     predecir desde el código.
  (p) => {
    if (!p.includes(SONDAS.bloque)) return '';
    for (const [clave, texto] of DEBE_EXCEPTUAR) {
      if (p.includes(SONDAS[clave]) && !p.includes(texto))
        return `prohibición viva que la excepción no nombra: "${SONDAS[clave]}"`;
    }
    return '';
  },
  // 9 · la prohibición de transcribir tiene que viajar siempre: es la
  //     mitad del prompt del control de pegado del guardrail.
  (p) => (p.includes(SONDAS.bloque) && !p.includes(SONDAS.noPegar))
    ? 'el bloque llega sin la prohibición de transcribir la nota' : '',
];

const cuenta = new Map(), ejemplo = new Map();
casos.forEach((c, i) => {
  for (const rev of REVISIONES) {
    const q = rev(prompts[i], c);
    if (!q) continue;
    cuenta.set(q, (cuenta.get(q) || 0) + 1);
    if (!ejemplo.has(q)) ejemplo.set(q,
      `${c.variante}/${c.etapa}/${c.objetivo}/${c.tono}/${c.extension}/${c.solucion}/${c.relacion}/monto:${c.incluirMonto?'sí':'no'}`);
  }
});

let fallo = false;

console.log(`combinaciones con oferta capturada: ${casos.length}  (${EJES.variante.join(', ')})\n`);
if (sondasMuertas.length) {
  fallo = true;
  console.log('✗ SONDAS MUERTAS — estas revisiones no vigilan nada:');
  for (const k of sondasMuertas) console.log(`      ${k} → «${SONDAS[k]}»`);
  console.log('   El texto del prompt cambió y la búsqueda se quedó atrás. Corrígela antes de creerle al resto.\n');
} else {
  console.log(`✓ ${Object.keys(SONDAS).length} sondas comprobadas vivas en el corpus\n`);
}

if (!cuenta.size) console.log('✓ ningún choque');
for (const [q, n] of [...cuenta].sort((a,b)=>b[1]-a[1])) {
  fallo = true;
  console.log(`${String((100*n/casos.length).toFixed(0)).padStart(3)}%  ${q}`);
  console.log(`      ej: ${ejemplo.get(q)}`);
}

// ── Y el control de pegado, que es lo que impide que el mensaje
//    transcriba la nota en vez de redactarla. Se prueba aparte porque
//    valida la SALIDA, no el prompt.
{
  const F = '\nControla Mx | Gestor asignado';
  const CIF = ['8420','5100','3320','1370','685','420','800','24','3','2'];
  const juicio = (t, nota) => {
    const r = validarSalidaIA(t, {contexto:'mensajes', permitirCifras:true,
      cifrasEsperadas:CIF, notaOferta:nota}).resultados.find(x => x.id === 'pegado');
    return r.pasa ? 'pasa' : (r.nivel === 'aviso' ? 'avisa' : 'caza');
  };

  // ── NOTAS CORTAS: LA VENTANA FIJA APAGABA LA COMPROBACIÓN ──────────
  // Con ventana de 8 palabras, una nota de 4 no producía ni un n-grama y
  // la rama devolvía «pasa» sin haber mirado nada — en silencio. Y la
  // ayuda del campo pide justo notas así ("escríbelo como te salga").
  // Estas dos se colaban pegadas tal cual antes de la ventana adaptativa.
  const NOTAS = [
    'Liq 5100 desc 3320 vig hoy',                                    // 4 palabras
    'REESTRUCTURA 24 sem de 420. Enganche 800. Vig 3 dias.',         // 6
    'PAGO REQ 1,370. Si no, compromiso 685 antes del viernes.',      // 8
    'Liquidacion con descuento. Paga 5,100 y se le condonan 3,320.', // 8
    'Regularizacion: cubre 2 sem atrasadas 1,370 y se reactiva linea.',
    'Liq con desc por cierre. Total 8,420. Paga 5,100 en 3 exhibiciones. Se condonan 3,320. Vig 05/09.',
  ];
  const colados = NOTAS.filter(n =>
    juicio('Buenas tardes, Sr. Contreras. Le escribe Ubaldo, de Controla Mx.\n\n'+n+'\n\n¿Me confirma hoy?'+F, n) === 'pasa');

  // Y una nota casi toda cifras: no hay redacción que medir, pero eso se
  // DICE. Un «pasa» aquí es el silencio que costó la tarde.
  const muda = juicio('Buenas tardes.\n\n5100 / 3320\n\n¿Confirma?'+F, '5100 / 3320');

  // Redactados de verdad: ninguno puede saltar, o el guardrail gasta una
  // segunda vuelta corrigiendo un mensaje que estaba bien.
  const BIEN = [
    ['Liq 5100 desc 3320 vig hoy',
     'Buenas tardes, Sr. Contreras. Le escribe Ubaldo Reyna, de Controla Mx.\n\nTengo autorizado un cierre para su cuenta: cubriendo 5,100 pesos queda saldada y los 3,320 restantes dejan de correr a su nombre.\n\nLe pido su respuesta hoy.'],
    ['REESTRUCTURA 24 sem de 420. Enganche 800. Vig 3 dias.',
     'Buen dia, Sr. Contreras. Le escribe Ubaldo Reyna, de Controla Mx.\n\nSe autorizo reacomodar su credito: con 800 pesos de entrada, su pago queda en 420 a la semana durante 24 semanas.\n\n¿Me confirma hoy?'],
    ['Liquidacion con descuento. Paga 5,100 y se le condonan 3,320.',
     'Buenas tardes, Sr. Contreras. Le escribe Ubaldo Reyna, de Controla Mx.\n\nHay una autorizacion vigente para su caso: con 5,100 pesos su adeudo queda cerrado y se le condonan 3,320 del saldo.\n\n¿Me confirma hoy?'],
  ];
  const falsos = BIEN.filter(([n,t]) => juicio(t+F, n) !== 'pasa');

  const errores = [];
  if (colados.length) errores.push(`${colados.length} pegado(s) literal(es) sin cazar: «${colados[0].slice(0,40)}…»`);
  if (muda === 'pasa') errores.push('nota casi toda cifras: pasa en silencio en vez de avisar');
  if (falsos.length)  errores.push(`${falsos.length} mensaje(s) bien redactado(s) rechazado(s)`);

  if (errores.length) { fallo = true; console.log('\n✗ control de pegado: ' + errores.join(' · ')); }
  else console.log(`\n✓ control de pegado: ${NOTAS.length} pegados cazados (incluidas notas de 4 y 6 palabras), ${BIEN.length} redactados aceptados, nota muda avisada`);
}

process.exit(fallo ? 1 : 0);
