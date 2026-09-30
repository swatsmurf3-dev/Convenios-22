#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// auditar-prompts.mjs — arma cientos de prompts reales y busca lo que
// se repite cuando no debería.
//
// NACIÓ DE UNA SEMANA ENTERA PERDIDA. Se ampliaron los pools tres veces
// seguidas mientras la repetición venía de líneas FIJAS que nadie había
// medido: [CONSECUENCIAS PERMITIDAS] en 432 de 432, un [CÓMO CIERRA] que
// dictaba el cierre y anulaba el pool de peticiones, y una rama del
// documento con el cierre escrito a mano que le PROHIBÍA pedir dinero.
//
// Un pool más grande no arregla nada si arriba hay una línea fija
// diciendo qué escribir. Esto lo detecta.
//
//   A · líneas de CONTENIDO presentes en casi todos los prompts
//   B · pools declarados que no llegan nunca al prompt
//   C · contradicciones: la misma frase mandada y prohibida a la vez
//   D · variedad real de cada eje rotativo
// ─────────────────────────────────────────────────────────────────────
import * as A from '../netlify/functions/armar-prompt.mjs';
import * as N from '../www/ia-nucleo.js';

const CLIENTE = {
  nombre:'RAFAEL CONTRERAS GONZALEZ', numCliente:'01-01-09305-1774743',
  cuotaSemanal:685, numeroPagos:52, pagosRealizados:9,
  fechaInicio:'2026-01-05', tipo:'convenio', telefono:'8341600611'
};

const BASE = { variante:'ficha', objetivo:'hoy', incluirMonto:true,
  montoManual:2056, atraso:3, perfil:'regular', nombreGestor:'Ubaldo',
  firmaTel:'8341600611', telefono:'8341600611' };

// Constantes que DEBEN ser fijas: ley, formato, fecha, identificación y
// prohibiciones. Una prohibición fija está bien — veta, no dicta.
// Cabeceras de sección y prohibiciones: fijas a propósito. Vetan o
// enmarcan, no dictan contenido. Lo que NO puede ser fijo es una línea
// que diga qué escribir.
// ── LA LISTA BLANCA CADUCA CON CADA REESCRITURA (v317, otra vez v321) ─
// En v321 volvió a pasar exactamente lo que este comentario avisaba. La
// cadencia de chat pasó de dos bloques a un párrafo corrido y la voz
// estrenó tres directivas, así que ocho líneas legítimas empezaron a
// contarse como contenido repetido. Fuera `- DOS bloques`, `- Dentro del
// segundo bloque` y `- Un mensaje de tres`; dentro las suyas.
// Llevaba `^- Un párrafo`, `^- Dos ideas` y `^- Tantos párrafos como
// partes`, que eran las líneas de la CADENCIA vieja. Al reescribirla en
// bloques, sus cuatro líneas nuevas —formato puro, igual que aquéllas—
// salieron marcadas como contenido fijo. Ocho falsos positivos.
//
// Es la misma clase de fallo que esta herramienta persigue: un detector
// escrito contra la redacción de hoy que se queda callado o gritando
// cuando la redacción cambia. Se sustituyen por las nuevas.
// ── v367: LA POSTURA ES FIJA, EL CONTENIDO NO ────────────────────────
// «DESDE DÓNDE ESCRIBES…» sale en el 100% y debe salir: es de dónde
// nace el tono que pidió Angel, y NO manda escribir nada — dice
// expresamente que no se escribe. La otra línea nueva es una
// prohibición (sin bloque del PAX no se nombran salidas), y las
// prohibiciones fijas son legítimas por la regla de arriba.
//
// ── LA COLUMNA ERA FIJA A PROPÓSITO (v365, retirada en v367) ────────────────────────────
// «Esta es la COLUMNA del mensaje…» aparece en el 100% de los prompts de
// chat y así tiene que ser: es la instrucción de Angel de septiembre de
// 2026 — puedo ayudarle, y para poder hacerlo necesito un abono suyo —, y
// su encargo fue literal, que TODOS los mensajes tengan esa finalidad.
// Lo que rota son los tres puntos de debajo (qué puedes, qué necesitas,
// en qué orden caen), y de eso responde `intercambio-varia.mjs`, que mide
// la rotación y comprueba que ninguna entrada traiga la frase escrita.
// Las cuatro líneas nuevas de [LEY] y [VOZ] entran por la regla de
// siempre: vetan, no dictan.
// ── v368: LA REESCRITURA DEL TONO CORTES ────────────────────────────
// Siete lineas de [VOZ] se reescribieron y sus prefijos viejos quedaron
// huerfanos: EXPLICA EL MECANISMO, ATRIBUYE, TU TRABAJO NO ES UN
// ARGUMENTO, Y NO SE DICE CON ADORNOS, QUE PUEDA DECIR QUE NO, Aunque
// sea corto y El dato se atribuye ya no existen en el nucleo. Se
// retiran: una entrada de lista blanca que no casa con nada es una
// puerta abierta esperando a que algun dia entre por ahi otra cosa.
//
// Entran las cuatro nuevas. CONCORDANCIA es de las que mas claramente
// deben ser fijas: no dice QUE escribir, dice que el genero del mensaje
// concuerde con el trato — y sale en todos porque en todos hace falta.
// Lo que rota de verdad son las lineas «Materia: …» del bloque de tono,
// y de esas responde `espejo-tono-cortes.mjs`, que mide su rotacion.
// ── v388: CIERRE_AMARRADO_SUAVE_IA, PARA 'seguimiento' ──────────────
// Nueva variante de «El cierre que amarra» sin la prohibición de sonar
// amable (ver ia-nucleo.js). Su primera línea reescribe la de siempre
// («El momento sigue siendo HOY» en vez de «El momento es HOY») y trae
// una línea nueva que antes no existía («Pero aquí no hay nada que
// exigir todavía…»). Las dos vetan/encuadran — no dictan redacción — así
// que entran por la misma regla de siempre.
// ── v422: LA PUERTA ABIERTA YA NO DICTA LA FÓRMULA ─────────────────
// «Para dejarle la puerta abierta usa "si le parece", "si gusta puedo…"»
// dictaba justo las fórmulas de aprobación que Angel rechazó («si le
// sirve», «¿le parece bien?», «avíseme si le queda bien»). Se reescribió
// describiendo el movimiento («La puerta abierta está en que ofreces…»):
// sigue siendo fija en 'seguimiento' y sigue encuadrando, no dictando, así
// que su prefijo nuevo sustituye al viejo, que ya no casa con nada.
const LEGITIMA = /^\[|^\[[A-ZÁÉÍÓÚÑ ·—-]+\]|PROHIBID|Prohibid|^Hoy es |^- NO |^- No |^- Nada de|^- Ojo con|^- C[ií]ñete|^- Trata al cliente|^- Una frase para decir qui[eé]n eres|^- Sal[uú]dalo|^- LA IDENTIFICACI[OÓ]N NO SE REINVENTA|^- QUI[EÉ]N ERES|^- Y SE DICE AS[IÍ]|^- Si falta trato_para_saludar|^- El nombre va UNA sola vez|^- Los montos|^- LA CIFRA ES INFORMACI|^- Y NUNCA seas t[uú] quien le fije el monto|^- SI .DATOS_CLIENTE. TRAE monto_en_atraso|^- Si .DATOS_CLIENTE. trae|^- La [uú]ltima l[ií]nea|^- UN SOLO P[AÁ]RRAFO|^- UN P[AÁ]RRAFO NO ES|^- Las partes del recorrido|^- De (tres|cuatro|cinco|seis|siete|nueve) a|^- Un mensaje maquetado|^- La firma|^- El encabezado|^- En el encabezado|^- Despu[eé]s, el nombre|^- Abre con un t[ií]tulo|^- Cuerpo en tercera|^- Las cifras van|^- El n[uú]mero de cliente|^- Puedes constatar|^- Las consecuencias que menciones|^- El [uú]nico plazo|^- LA PRUEBA|^- Casos t[ií]picos|^- L[eé]xico de constataci|^- El momento es HOY|^- El momento sigue siendo HOY|^- Pero aqu[ií] no hay nada que exigir todav[ií]a|^- Ofrecer que pases es distinto de exigirle|^- La puerta abierta est[aá] en que ofreces|^- El cierre |^- El documento existe|^- Un hecho por rengl|^- Si nombras|^- Si saludas|^- Los d[ií]as que|^- Si ofreces|^- Si el campo trae|^- Si DATOS|^- USTED siempre|^- RITMO|^- Verbos de gesti|^- Ortograf|^- QUIEN HABLA ES UNA PERSONA|^- DE TU RUTA SOLO SE AFIRMA HOY|^- LA CORDIALIDAD ES DE VERDAD|^- CONCORDANCIA|^- PRUEBA FINAL|^No menciones ning|^- Plantea las dos ramas|^- Todo lo que en otra|^- La firmeza NO viene|^- Tono firme|^- Todo el mensaje debe ir|^- El verbo de la visita|^- La pregunta central|^- Que responderte sea|^- Objetivo: sonar|^- Y justo debajo|^- La visita se menciona|^- DI A QU[EÉ] VIENES|^- ERES ALGUIEN QUE LO EST|^- UNA SOLA COSA PEDIDA|^- DISC[UÚ]LPATE POR ESCRIBIRLE|^- PONTE A SUS [OÓ]RDENES|^- LA PUERTA SE ABRE CON UNA COSA CONCRETA|^- LA COLUMNA SE DICE EN UN SOLO SENTIDO|^- LA SALIDA NUNCA LLEVA CIFRA INVENTADA|^- DA POR HECHO QUE YA LO APRETARON|^DESDE D[OÓ]NDE ESCRIBES|^- Plan de pago, liquidaci|^PROHIBIDO nombrar ofertas|^- SIN BLOQUE DEL PAX|^- NO HABLES DE TU PUESTO|^- LA PUERTA NO SE ABRE|^- T[UÚ] NO ERES EL QUE APRIETA|^- ANTES DE ENTREGAR|^- La cantidad que [ée]l abone la decide [ée]l|^- LA CUENTA ES SUYA|^- GASTADAS DE TANTO SALIR|^- Tantos rengl[oa]nes de cuerpo|^La palanca con la que lo mueves|^Y esto es lo que el cliente GANA|^Avance del cliente:/;

const casos = [];
for (const etapa of ['visita','seguimiento','notificacion'])
  for (const tono of ['suave','media','alta'])
    for (const extension of ['corto','normal','detallado'])
      casos.push({ etapa, tono, extension });

const REP = 14;
const porEtapa = new Map();
const todos = [];

for (const c of casos) {
  for (let r = 0; r < REP; r++) {
    const p = A.armarCobranza({ cliente: CLIENTE,
      opciones: { ...BASE, ...c }, memoria: {} }).systemPrompt;
    todos.push(p);
    if (!porEtapa.has(c.etapa)) porEtapa.set(c.etapa, []);
    porEtapa.get(c.etapa).push(p);
  }
}

let fallos = 0;
const mal = m => { console.log('  ✗ ' + m); fallos++; };

// ── A · Contenido fijo ──────────────────────────────────────────────
console.log('── A · líneas de CONTENIDO en >=90% de los prompts ──');
for (const [etapa, ps] of porEtapa) {
  const freq = new Map();
  for (const p of ps) {
    const enc = p.split('[ASÍ SUENA]')[0];
    new Set(enc.split('\n').map(l => l.trim()).filter(l => l.length > 55))
      .forEach(l => freq.set(l, (freq.get(l) || 0) + 1));
  }
  const fijas = [...freq.entries()]
    .filter(([l, c]) => c >= ps.length * 0.9 && !LEGITIMA.test(l))
    .map(([l]) => l);
  if (!fijas.length) console.log('  ✓ ' + etapa);
  else { fijas.forEach(l => mal(etapa + ' — fija: ' + l.slice(0, 105))); }
}

// ── B · Pools que no llegan ─────────────────────────────────────────
console.log('\n── B · pools declarados que no aparecen en ningún prompt ──');
const muestra = (arr, f) => (arr || []).map(f).filter(Boolean);
const POOLS = [
  ['BENEFICIOS_IA',   muestra(N.BENEFICIOS_IA, b => b.mov && b.mov[0])],
  ['PETICIONES_IA',   N.PETICIONES_IA],
  ['PETICIONES_DOC_IA', N.PETICIONES_DOC_IA],
  ['PETICIONES_RESPUESTA_IA', N.PETICIONES_RESPUESTA_IA],
  ['ESQUELETOS_V2_IA', N.ESQUELETOS_V2_IA],
  ['ESQUELETOS_DOC_V2_IA', N.ESQUELETOS_DOC_V2_IA],
  ['ESQUELETOS_DOC_CORTOS_V2_IA', N.ESQUELETOS_DOC_CORTOS_V2_IA],
  ['ESQUELETOS_DOC_LARGOS_V2_IA', N.ESQUELETOS_DOC_LARGOS_V2_IA],
  ['APERTURAS_ESTILO_IA', muestra(N.APERTURAS_ESTILO_IA, a => a.txt || a)],
];
const corpus = todos.join('\n');
for (const [nombre, items] of POOLS) {
  if (!items || !items.length) { mal(nombre + ' — vacío o no exportado'); continue; }
  const vistos = items.filter(t => corpus.includes(String(t).slice(0, 45))).length;
  // DORMIDO NO ES MUERTO. ESQUELETOS_V2_IA es la estructura de banda
  // media; con visita y seguimiento en extensionMax:'corto' no se pide,
  // pero se conserva entero y vivo debajo porque quitar el techo tiene
  // que ser UNA linea. Se avisa, no se falla. Si algun dia se retira el
  // techo y sigue sin llegar, eso si es un fallo y volvera a serlo.
  const DORMIDOS = ['ESQUELETOS_V2_IA'];
  if (vistos === 0 && DORMIDOS.includes(nombre))
    console.log('  ~ ' + nombre + ' — dormido: ninguna situacion alcanza su banda');
  else if (vistos === 0) mal(nombre + ' — 0 de ' + items.length + ' llegan al prompt');
  else if (vistos < items.length)
    console.log('  ~ ' + nombre + ' — ' + vistos + '/' + items.length +
                ' (normal si la situación filtra alguno)');
  else console.log('  ✓ ' + nombre + ' — ' + vistos + '/' + items.length);
}

// ── C · Contradicciones ─────────────────────────────────────────────
// Una frase entrecomillada que aparece a la vez en una línea que MANDA y
// en una que PROHÍBE. Es lo que pasó con "historial sano para futuras
// operaciones": listado como relleno a evitar y a la vez inyectado como
// beneficio a desarrollar.
console.log('\n── C · frases mandadas y prohibidas en el mismo prompt ──');
let contras = 0;
for (const p of todos.slice(0, 60)) {
  const lineas = p.split('\n');
  const prohibidas = new Set();
  for (const l of lineas)
    if (/PROHIBID|Prohibid|relleno|evita|no digas|NO menciones/i.test(l))
      (l.match(/"[^"]{15,}"/g) || []).forEach(q => prohibidas.add(q.toLowerCase()));
  for (const l of lineas) {
    if (/PROHIBID|Prohibid|relleno|evita|no digas|NO menciones/i.test(l)) continue;
    for (const q of prohibidas) {
      const nucleo = q.replace(/"/g, '').slice(0, 26);
      if (nucleo.length > 20 && l.toLowerCase().includes(nucleo)) {
        mal('contradicción: ' + nucleo + '… mandada y prohibida');
        contras++;
      }
    }
  }
  if (contras > 3) break;
}
if (!contras) console.log('  ✓ ninguna');

// ── D · Variedad de los ejes rotativos ──────────────────────────────
// EL EJE 'beneficio' SE MEDÍA POR EL VERBO (v317). La regla era una
// lista de cabezas imperativas —Explica|Haz ver|Señala|…— y al
// reescribir BENEFICIOS_IA en forma de «Materia: … Ángulo — …» dejó de
// casar con todo: reportó UNA variante donde había 32, y CERO en
// notificación. Un detector que se apaga en silencio al cambiar la
// redacción es peor que no tenerlo.
//
// Ahora se localiza el BLOQUE por su encabezado —que sí es fijo, y por
// eso está en LEGITIMA— y se cuentan sus viñetas. Reescribir el pool ya
// no lo rompe.
console.log('\n── D · variedad real por eje ──');
const vinetasTras = enc => p => {
  const bloque = p.split('[ASÍ SUENA]')[0].split(enc)[1];
  if (!bloque) return [];
  return bloque.split('\n').map(l => l.trim())
    .filter(l => l.startsWith('·')).map(l => l.slice(0, 200));
};
const porRegex = rx => p => p.split('[ASÍ SUENA]')[0].split('\n')
  .map(l => l.trim()).filter(l => rx.test(l)).map(l => l.slice(0, 200));

const ejes = [
  ['beneficio', vinetasTras('Y esto es lo que el cliente GANA')],
  ['palanca',   vinetasTras('palanca')],
  ['petición',  porRegex(/(Para cerrar,|Cierra (solicitando|pidiendo))/)],
  ['esqueleto', porRegex(/(recorre est[eo]|recorre estas partes)/)],
];
for (const [etapa, ps] of porEtapa) {
  const out = [];
  for (const [nombre, saca] of ejes) {
    const v = new Set();
    for (const p of ps) saca(p).forEach(l => v.add(l));
    out.push(nombre + ': ' + v.size);
    // Cero es legítimo: notificación no lleva palancas de conversación.
    if (v.size === 1) mal(etapa + ' — ' + nombre + ' tiene UNA sola variante');
  }
  console.log('  ' + etapa.padEnd(14) + out.join(' · '));
}

// ── E · frases LITERALES en instrucciones ───────────────────────────
// LA CLASE DE FALLO QUE SE ESCAPÓ TRES VECES. Una frase entrecomillada
// dentro de una instrucción NO se lee como ejemplo: se copia palabra por
// palabra en el mensaje. Pasó con "reduce el saldo sobre el cual se
// calculan los intereses", con "mi registro marca" y con "lo cual suma"
// — las tres escritas en [VOZ], las tres en el 100% de los mensajes.
//
// En una PROHIBICIÓN sí puede ir entrecomillada: ahí nombrar la frase es
// el punto. En una instrucción que manda, no.
console.log('\n── E · frases literales copiables en instrucciones ──');
const literales = new Map();
for (const p of todos) {
  for (const l of p.split('[ASÍ SUENA]')[0].split('\n')) {
    if (/PROHIB|Prohibid|Nunca|nunca|NO digas|No digas|no ofrezcas|Nada de|relleno|evita|EXACTAMENTE|exactamente|del tipo|precedido de/i.test(l)) continue;
    (l.match(/"[^"]{12,90}"/g) || []).forEach(q => {
      // El nombre del cliente y la firma son datos, no redacción.
      // Nombres y firma son DATOS de formato, no redacción que se copie.
      if (/CONTRERAS|Contreras|YANEZ|Yanez|Gestor asignado|8341|C\. Nombre/.test(q)) return;
      literales.set(q, (literales.get(q) || 0) + 1);
    });
  }
}
const graves = [...literales.entries()].filter(([, c]) => c >= todos.length * 0.5);
if (!graves.length) console.log('  ✓ ninguna en más de la mitad de los prompts');
graves.forEach(([q, c]) => mal('literal en ' + Math.round(c*100/todos.length) + '% de los prompts: ' + q));
const leves = [...literales.entries()].filter(([, c]) => c < todos.length * 0.5 && c >= todos.length * 0.08);
if (leves.length) console.log('  ~ ' + leves.length + ' literales en pools rotativos (aceptable: cada una sale en una fracción)');

// ── F · cobertura de bandas de longitud ─────────────────────────────
// Si un grupo no tiene ningún ejemplo del tamaño que se pide, el selector
// cae al margen y enseña uno de otra talla: se piden 3 párrafos y se
// enseña uno de 6, o al revés. Es el fallo de longitud que ha reaparecido
// cuatro veces por distintas puertas.
//
// Y al revés también importa: un ejemplo CORTO dentro del pool LARGO le
// enseña al modelo a quedarse corto justo cuando se pidió desarrollo.
console.log('\n── F · cobertura de bandas y pureza de los pools ──');
// v321: TERCERA copia de esta medida que había en el repo. Las tres se
// desincronizaron al pasar la cadencia de chat a un párrafo corrido —
// el motor midió frases y las dos herramientas siguieron midiendo
// párrafos, así que reportaban 0 ejemplos en banda con doce dentro.
// Ahora se importa la del núcleo y no hay copia que se quede atrás.
const medir = t => N.medirEjemploIA(String(t));
// ── DOS ESCALAS, PORQUE HAY DOS MEDIOS (v322) ──────────────────────
// Estas cifras estaban a mano y en unidades de DOCUMENTO. Desde que la
// cadencia de chat es un párrafo corrido, el mensaje se mide en frases y
// las bandas de chat viven en `instrChat`. Medir los pools de chat con
// 8-12 decía "sin ejemplo en la banda detallado" habiendo cuatro dentro.
// Se leen del catálogo para que no vuelvan a quedarse atrás.
const _banda = txt => {
  const m = String(txt).match(/(\d+)\s*a\s*(\d+)\s*(?:l[ií]nea|frase)/i);
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
};
const BANDAS_DOC  = Object.fromEntries(N.EXTENSIONES_IA.map(e => [e.v, _banda(e.instr)]));
const BANDAS_CHAT = Object.fromEntries(N.EXTENSIONES_IA.map(e => [e.v, _banda(e.instrChat || e.instr)]));
const ES_DOC = ['notificacion', 'notif\u00b7sinmonto'];
const BANDAS = BANDAS_DOC;
const GRUPOS = [
  ['visita',        N.EJEMPLOS_FEWSHOT_IA.visita,       N.EJEMPLOS_FEWSHOT_LARGOS_IA.visita],
  ['seguimiento',   N.EJEMPLOS_FEWSHOT_IA.seguimiento,  N.EJEMPLOS_FEWSHOT_LARGOS_IA.seguimiento],
  ['notificacion',  N.EJEMPLOS_FEWSHOT_IA.notificacion, null],
  ['ultima',        N.EJEMPLOS_FEWSHOT_IA.ultima,       N.EJEMPLOS_FEWSHOT_LARGOS_IA.ultima],
  ['notif·sinmonto',N.EJEMPLOS_NOTIF_SIN_MONTO_IA,      null],
  // v328. Se miden como 'visita' porque es la misma banda de chat y el
  // mismo techo de extensión: son el pool de esa situación cuando la
  // nota dice que ya le escribiste. Sin esta línea eran los dos únicos
  // pools del archivo que nadie medía por longitud.
  ['previo',        N.EJEMPLOS_FEWSHOT_IA.previo,        N.EJEMPLOS_FEWSHOT_LARGOS_IA.previo],
  ['previoMonto',   N.EJEMPLOS_FEWSHOT_IA.previoMonto,   N.EJEMPLOS_FEWSHOT_LARGOS_IA.previoMonto],
  ['previoSeg',     N.EJEMPLOS_FEWSHOT_IA.previoSeg,     N.EJEMPLOS_FEWSHOT_LARGOS_IA.previoSeg],
  ['previoSegMonto',N.EJEMPLOS_FEWSHOT_IA.previoSegMonto,N.EJEMPLOS_FEWSHOT_LARGOS_IA.previoSegMonto],
];
// ── QUE BANDAS PUEDE PEDIR CADA SITUACION (v316) ───────────────────
// Antes se daban las tres por hechas. 'visita' y 'seguimiento' llevan
// extensionMax:'corto', asi que normal y detallado ya no se les pueden
// pedir: exigirles un ejemplo de 8-12 lineas era pedir texto que nadie
// va a ver nunca. Se le pregunta al arbitro en vez de suponerlo, para
// que el dia que se quite el techo esto vuelva solo.
const bandasDe = etapa => Object.keys(BANDAS).filter(b => {
  const eq = b === 'detallado' ? 'largo' : b;
  const r = N.resolverSituacionV2({ etapa, extension: eq });
  return r.extensionEf === eq;
});
for (const [nombre, corto, largo] of GRUPOS) {
  const partes = [];
  // v328/v329: los cuatro de trato previo heredan las bandas vivas de la
  // situación a la que sustituyen — 'seguimiento' los dos que no afirman
  // el adeudo, 'visita' los otros dos. No
  // son una situación del árbitro —bandasDe() no los conoce y devolvería
  // las tres, incluidas las que el techo de extensión no deja pedir
  // nunca— así que se le pregunta por la situación a la que sustituyen.
  const paraBandas = /^previoSeg/.test(nombre) ? 'seguimiento'
                   : /^previo/.test(nombre)    ? 'visita' : nombre;
  const vivas = ['notificacion','ultima','notif\u00b7sinmonto'].includes(nombre)
    ? Object.keys(BANDAS) : bandasDe(paraBandas);
  const escala = ES_DOC.includes(nombre) ? BANDAS_DOC : BANDAS_CHAT;
  for (const [b, [mn, mx]] of Object.entries(escala)) {
    if (!vivas.includes(b)) continue;
    const pool = (b === 'detallado' && largo) ? largo : corto;
    const n = pool.filter(e => { const m = medir(e); return m >= mn && m <= mx; }).length;
    partes.push(b + ':' + n);
    if (!n) mal(nombre + ' — sin ejemplo en la banda ' + b + ' (' + mn + '-' + mx + ')');
  }
  // Un corto colado en el pool largo enseña a quedarse corto. El piso es
  // el mínimo de la banda detallado de ESE medio, no un 7 escrito a mano.
  if (largo) {
    const piso = escala.detallado[0];
    const intrusos = largo.filter(e => medir(e) < piso).length;
    if (intrusos) mal(nombre + ' — ' + intrusos + ' ejemplo(s) por debajo de ' + piso + ' en el pool LARGO');
  }
  const dup = corto.length - new Set(corto).size;
  if (dup) mal(nombre + ' — ' + dup + ' ejemplo(s) duplicado(s)');
  console.log('  ' + nombre.padEnd(16) + partes.join('  '));
}

console.log('\n════ prompts auditados: ' + todos.length + ' · PROBLEMAS: ' + fallos + ' ════');
process.exit(fallos ? 1 : 0);
