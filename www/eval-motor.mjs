// ═══════════════════════════════════════════════════════════════════════════
// eval-motor.mjs — el banco de pruebas del generador
// Conv·AU / Convenios · Controla Mx
//
// QUÉ ES
// Genera un lote de mensajes con clientes de prueba, los pasa por el
// guardrail y devuelve NÚMEROS: cuántos salieron limpios, qué regla es la
// que más falla, y cuánto costó. Es el harness que `puntuarLote()` estaba
// esperando desde que se escribió — la función existía en ia-guardrail.js
// y no la llamaba nadie.
//
// PARA QUÉ SIRVE DE VERDAD
// Para no volver a cambiar un prompt a ciegas. Hoy, tocar una instrucción
// y ver "salió bonito" en dos mensajes no dice nada: una redacción nueva
// puede subir el tuteo del 2% al 15% y no se nota hasta que un cliente lo
// recibe. Con esto corres el mismo set antes y después y comparas.
//
// ── LO QUE SE CORRIGIÓ EN ESTA VERSIÓN, Y POR QUÉ ────────────────────
//
// EL ARNÉS MEDÍA EL VACÍO Y NO AVISABA. Las palancas `--sin-checklist` y
// `--sin-contraejemplo` recortaban por etiqueta —[CHECKLIST FINAL] y
// [EJEMPLO — ASÍ NO]— y las dos SALIERON DEL PROMPT EN v377. El `replace`
// no casaba, devolvía el mismo string, el lote se corría con el prompt
// ENTERO, y el resultado se rotulaba "sin checklist". Quien comparara
// contra una base concluiría "quitarlo no empeora": cierto por accidente,
// porque nunca se quitó.
//
// Y la corrección ya estaba escrita aquí mismo: `--sin-limites` sí medía
// la longitud antes y después y moría con un mensaje claro. Las otras dos
// no llevaban esa guardia. Ahora TODAS pasan por el mismo sitio y ninguna
// puede recortar cero en silencio.
//
// `--sin-limites` además cortaba la mitad de lo que decía: buscaba
// [LÍMITES INQUEBRANTABLES] (que también salió en v377) y [CONSECUENCIAS
// PERMITIDAS] (que sigue vivo). Cortaba una, la longitud cambiaba, la
// guardia pasaba, y el comentario seguía diciendo "los dos bloques
// legales, de golpe". Medía una cosa y decía que medía dos.
//
// LAS OTRAS CUATRO, del mismo día:
//   · El arnés mandaba `temperature`/`topP`/`topK` A MANO en vez de pedir
//     la configuración al motor. Es la lección de MODELO_IA otra vez: un
//     valor en dos sitios se desincroniza. Ahora usa configGeneracionIA().
//   · `--n 12` cortaba `casos.slice(0,12)` sobre una lista ordenada por
//     cliente, así que un lote corto SOLO veía a los dos primeros y NUNCA
//     al cliente de ruta — el que más cosas ha roto. Ahora el orden es
//     diagonal: los primeros seis casos ya traen los seis clientes y las
//     seis combinaciones.
//   · Una respuesta sin texto se contaba como "sin texto" y ya. No
//     distinguía bloqueo del filtro, MAX_TOKENS o corte de red. Ahora se
//     lee `finishReason` y `promptFeedback.blockReason` y el resumen los
//     desglosa. Aquí es donde sale gratis saber si el filtro de seguridad
//     está tumbando mensajes de cobranza: sin gastar un APK.
//   · Un 429 o un corte de red envenenaba la corrida entera. Ahora se
//     reintenta con espera creciente, como ya hacía centro-envio.js.
//
// CÓMO SE CORRE  (Termux, desde la raíz del proyecto)
//     node www/eval-motor.mjs                     → el set completo
//     node www/eval-motor.mjs --n 6               → 6 casos (cubre los 6 clientes)
//     node www/eval-motor.mjs --etiquetas         → lista los bloques y sale
//     node www/eval-motor.mjs --sin "CADENCIA"    → A/B: quita ese bloque
//     node www/eval-motor.mjs --sin-ejemplo       → A/B: quita [ASÍ SUENA]
//     node www/eval-motor.mjs --sin-limites       → A/B: quita [CONSECUENCIAS
//                                                   PERMITIDAS]. SOLO MEDICIÓN —
//                                                   nunca sale de este arnés.
//     node www/eval-motor.mjs --modelo X          → mide con otro modelo
//     node www/eval-motor.mjs --guardar base      → guarda el resultado
//     node www/eval-motor.mjs --contra base       → compara contra lo guardado
//
// CÓMO SE AÑADE UNA PALANCA NUEVA
// No se escribe una regex. Se corre `--etiquetas` para ver qué bloques
// existen HOY y se pasa el nombre a `--sin`. Si el bloque no está, el
// arnés muere diciendo cuáles sí están. Eso es lo que faltaba.
//
// LO QUE NO HACE
// No juzga si el mensaje es persuasivo — eso lo decides tú leyéndolo. Mide
// cumplimiento, que es lo que sí es objetivo y lo que tiene riesgo legal.
// Los mensajes generados quedan en eval-salida.txt para que los leas.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import {
  MODELOS_REDACCION,
  ETAPAS_IA, TONOS_IA, EXTENSIONES_IA, SOLUCIONES_IA,
  construirSystemPromptV2IA, construirBloqueDatosIA,
  obtenerConsecuenciasIA, obtenerBloqueAvanceIA, calcularSaldoConvenioIA,
  configGeneracionIA,
} from './ia-nucleo.js';
import { puntuarLote, cifrasAutorizadasIA, validarSalidaIA } from './ia-guardrail.js';

const PROXY = 'https://magenta-chaja-f4a2b0.netlify.app/.netlify/functions/gemini-proxy';

// ── ARGUMENTOS ─────────────────────────────────────────────────────────────
const argv = process.argv.slice(2);
const flag = (n) => argv.includes('--' + n);
const valor = (n, def) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : def; };

// El modelo por omisión del arnés es el de REDACCIÓN, el mismo que ahora
// escribe en producción. Se puede fijar otro para medir el salto:
//     node www/eval-motor.mjs --modelo gemini-3.1-flash-lite --contra base
const MODELO = valor('modelo', MODELOS_REDACCION[0]);

// El tipo decide el perfil de generación en configGeneracionIA(). Los
// mensajes al cliente son 'cobranza' → perfil 'redaccion', que es
// exactamente lo que corre en producción.
const TIPO = 'cobranza';

const SOLO_ETIQUETAS = flag('etiquetas');
const GUARDAR = valor('guardar', null);
const CONTRA  = valor('contra', null);

// ── LAS PALANCAS A/B ───────────────────────────────────────────────────
// Cada una es el NOMBRE de un bloque del prompt. No hay regex que
// mantener: el recorte y la comprobación son los mismos para todas.
//
// --sin-limites: mide cuánto de la sosería del mensaje viene del peso de
// las reglas legales.
//
// NO EXISTE FUERA DE ESTE ARCHIVO. El prompt que se despliega siempre las
// lleva. Un experimento que pueda salir por WhatsApp firmado con el
// nombre y el teléfono del gestor no es un experimento, es un incidente:
// el 284 Bis del CPF castiga la cobranza extrajudicial ilegítima y quien
// firma es él, no el banco.
const PALANCAS = [];
if (flag('sin-limites')) PALANCAS.push('CONSECUENCIAS PERMITIDAS');
if (flag('sin-ejemplo'))  PALANCAS.push('ASÍ SUENA');
if (flag('sin-cadencia')) PALANCAS.push('CADENCIA');
for (let i = 0; i < argv.length; i++) if (argv[i] === '--sin' && argv[i + 1]) PALANCAS.push(argv[i + 1]);

// ── PALANCAS RETIRADAS — no se borran, se anotan ───────────────────────
// Sus bloques salieron del prompt en v377. Si alguien las vuelve a
// escribir de memoria, que se entere aquí y no tres corridas después.
const RETIRADAS = {
  'sin-checklist':     '[CHECKLIST FINAL] salió del prompt en v377.',
  'sin-contraejemplo': '[EJEMPLO — ASÍ NO] salió del prompt en v377.',
};
for (const [f, porque] of Object.entries(RETIRADAS)) {
  if (flag(f)) {
    console.error(`\n[eval] --${f} ya no mide nada. ${porque}`);
    console.error('       Corre --etiquetas para ver los bloques que existen hoy.\n');
    process.exit(1);
  }
}

// ── EL GOLDEN SET ──────────────────────────────────────────────────────────
// Clientes inventados pero con la forma de los reales: mezcla de días de
// pago, con y sin monto, avance alto y bajo, nombres con acento y sin él,
// y un cliente de ruta (sin convenio) porque es el que más ha roto cosas.
//
// PARA AMPLIARLO: agrega casos que hayan fallado en campo. Un caso que
// falló una vez es el que más vale la pena tener aquí — así no vuelve.
const CLIENTES = [
  { nombre:'María Guadalupe Hernández', numCliente:'0139-02720-4774', cuotaSemanal:350, numeroPagos:52, pagosRealizados:41, diaPago:'Lunes',     tipo:'convenio' },
  { nombre:'Jose Luis Ramirez',          numCliente:'0139-01188-2031', cuotaSemanal:280, numeroPagos:65, pagosRealizados:9,  diaPago:'Martes',    tipo:'convenio' },
  { nombre:'Ana Sofía Pérez Cruz',       numCliente:'0139-04412-9903', cuotaSemanal:600, numeroPagos:26, pagosRealizados:22, diaPago:'Miércoles', tipo:'convenio' },
  { nombre:'Roberto Carlos Méndez',      numCliente:'0139-00931-5520', cuotaSemanal:150, numeroPagos:104,pagosRealizados:3,  diaPago:'Jueves',    tipo:'convenio' },
  { nombre:'Leticia Ortiz',              numCliente:'0139-03377-1284', cuotaSemanal:420, numeroPagos:52, pagosRealizados:26, diaPago:'Viernes',   tipo:'convenio' },
  { nombre:'Juan Pablo Vazquez',         numCliente:'0139-02001-6647', cuotaSemanal:0,   numeroPagos:0,  pagosRealizados:0,  diaPago:'Sábado',    tipo:'ruta'     },
];

// Cada combinación es un caso. Se cruzan etapa × monto para cubrir lo que
// más importa: el camino CON cifras es el de mayor riesgo y hasta v141 era
// justo el que el guardrail no verificaba.
const COMBOS = [
  { etapa:'visita',       objetivo:'auto',         tono:'cercano',  monto:false, extension:'normal'    },
  { etapa:'seguimiento',  objetivo:'abono',        tono:'firme',    monto:true,  extension:'normal'    },
  { etapa:'seguimiento',  objetivo:'plan',         tono:'empatico', monto:true,  extension:'detallado' },
  // v387 escalona 'notificacion' por diasAtraso (ver UMBRAL_ATRASO_*_DIAS
  // en ia-nucleo.js), pero hasta esta versión el arnés nunca lo mandaba:
  // obtenerConsecuenciasIA(etapaObj.v) se llamaba sin segundo argumento, así
  // que TODO caso de 'notificacion' caía en diasAtraso=undefined → nivel
  // 'alto' por diseño (nunca se oculta por falta de dato) — el arnés jamás
  // pudo ejercitar 'bajo' ni 'medio', y una corrida "verificada" contra 60
  // días no distinguía "respeta el dato" de "siempre cae a alto". Los
  // cuatro casos de abajo cubren los tres niveles reales más el caso sin
  // dato, que es el que ya cubrían los dos de antes.
  { etapa:'notificacion', objetivo:'auto',         tono:'formal',   monto:false, extension:'corto', diasAtraso:10 },  // bajo
  { etapa:'notificacion', objetivo:'liquidacion',  tono:'firme',    monto:true,  extension:'corto', diasAtraso:30 },  // medio
  { etapa:'notificacion', objetivo:'auto',         tono:'formal',   monto:false, extension:'corto', diasAtraso:60 },  // alto
  { etapa:'notificacion', objetivo:'liquidacion',  tono:'firme',    monto:true,  extension:'corto'                },   // sin dato (v297: era 'ultima'; sirve además para ver el piso de extension)
  { etapa:'seguimiento',  objetivo:'reestructura', tono:'cercano',  monto:false, extension:'normal'    },
];

// ── RECORTE VERIFICADO DE BLOQUES ──────────────────────────────────────
// Un bloque va desde una línea que EMPIEZA por [ETIQUETA] hasta la
// siguiente línea que empiece igual, o hasta el final. Se parte por
// líneas y no con una expresión regular a propósito: dentro de un bloque
// hay corchetes por todas partes —"(01-01-09305-1774743)", listas,
// ejemplos— y una regex glotona se come lo que no debe sin decirlo.
function partirEnBloques(prompt) {
  const bloques = [];
  let actual = { etiqueta: null, lineas: [] };
  bloques.push(actual);
  for (const linea of prompt.split('\n')) {
    const m = /^\[([^\]]{3,80})\]/.exec(linea);
    if (m) { actual = { etiqueta: m[1], lineas: [linea] }; bloques.push(actual); }
    else actual.lineas.push(linea);
  }
  return bloques.filter(b => b.etiqueta !== null || b.lineas.join('').trim());
}

function etiquetasDe(prompt) {
  return partirEnBloques(prompt).map(b => b.etiqueta).filter(Boolean);
}

// Devuelve { prompt, cortadas:[...] }. Nunca lanza: el que decide si un
// recorte de cero es un fallo es quien tiene el lote entero delante, no
// un caso suelto — hay bloques que legítimamente no salen en todas las
// situaciones (CONSECUENCIAS PERMITIDAS no está en las que no las tienen).
function recortarBloques(prompt, etiquetas) {
  if (!etiquetas.length) return { prompt, cortadas: [] };
  const quiero = new Set(etiquetas.map(e => e.toUpperCase()));
  const cortadas = [];
  const quedan = partirEnBloques(prompt).filter(b => {
    const hit = b.etiqueta && quiero.has(b.etiqueta.toUpperCase());
    if (hit) cortadas.push(b.etiqueta);
    return !hit;
  });
  const texto = quedan.map(b => b.lineas.join('\n')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { prompt: texto, cortadas };
}

// ── ARMADO DE UN CASO ──────────────────────────────────────────────────────
function construirCaso(c, combo) {
  const etapaObj    = ETAPAS_IA.find(e => e.v === combo.etapa)    || ETAPAS_IA[0];
  const tonoObj     = TONOS_IA.find(t => t.v === combo.tono)      || TONOS_IA[0];
  const solucionObj = SOLUCIONES_IA.find(s => s.v === combo.objetivo) || SOLUCIONES_IA[0];
  const extObj      = EXTENSIONES_IA.find(e => e.v === combo.extension) || EXTENSIONES_IA[0];

  const saldoNum = calcularSaldoConvenioIA(c);
  const cuotaNum = c.cuotaSemanal || 0;
  const incluirMonto = combo.monto && saldoNum > 0;
  // combo.diasAtraso solo lo traen los casos de 'notificacion' de arriba;
  // sin ese campo queda en 0, que nivelRiesgoAtrasoIA ya trata como "sin
  // dato" (cae a 'alto'), igual que hacía el 0 fijo de antes en las otras
  // etapas — no cambia nada para ellas, solo deja de forzarlo también
  // aquí.
  const diasAtraso = combo.diasAtraso || 0;

  const promptCompleto = construirSystemPromptV2IA({
    etapaObj, tonoObj, solucionObj,
    extensionInstr: `El mensaje debe tener ${extObj.instr}.`,
    horaLimiteLinea: '',
    nombreGestor: 'Ángel',
    firmaTelLinea: '',
    incluirMonto,
    perfilPago: (c.pagosRealizados > 20 ? 'bueno' : 'irregular'),
    bloqueConsecuencias: obtenerConsecuenciasIA(etapaObj.v, diasAtraso),
    bloqueAvance: obtenerBloqueAvanceIA(c, incluirMonto),
    bloqueNoRepetir: '',
    bloqueVariedad: '',
    bloqueContexto: '',
    cierreInstr: '',
    esLargo: combo.extension === 'detallado',
  });

  // El recorte se hace sobre el prompt YA ARMADO, no sobre el motor: así
  // el archivo de producción no se toca para experimentar, y una prueba
  // nunca puede dejar el prompt real a medias.
  const { prompt: systemPrompt, cortadas } = recortarBloques(promptCompleto, PALANCAS);

  const userPrompt = construirBloqueDatosIA(
    c, cuotaNum, saldoNum, '', 'Ángel', incluirMonto, diasAtraso, 'dias'
  );

  const etiquetaAtraso = combo.etapa === 'notificacion'
    ? ` · ${diasAtraso > 0 ? diasAtraso + 'd' : 'sin dato'}`
    : '';
  return {
    etiqueta: `${c.nombre.split(' ')[0]} · ${combo.etapa}${etiquetaAtraso} · ${combo.monto ? 'con monto' : 'sin monto'}`,
    systemPrompt, userPrompt, cortadas,
    etiquetasDisponibles: etiquetasDe(promptCompleto),
    opciones: {
      contexto: 'mensajes',
      permitirCifras: incluirMonto,
      cifrasEsperadas: cifrasAutorizadasIA(saldoNum, cuotaNum, c.numCliente),
    },
  };
}

// ── LLAMADA AL MODELO ──────────────────────────────────────────────────────
// La configuración NO se escribe a mano aquí. Se le pide al motor, que es
// el que la usa en producción: si el arnés midiera con otros parámetros,
// estaría midiendo otra cosa. Es la lección de MODELO_IA aplicada al
// banco de pruebas.
const GEN_CFG = configGeneracionIA(TIPO, MODELO);

async function generar(caso) {
  let res, json;
  try {
    res = await fetch(PROXY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modelo: MODELO,
        systemInstruction: { parts: [{ text: caso.systemPrompt }] },
        contents: [{ parts: [{ text: caso.userPrompt }] }],
        generationConfig: GEN_CFG,
      }),
    });
    json = await res.json();
  } catch (e) {
    // Un corte de red no es un fallo del prompt. Se marca reintentable
    // para que una raya de cobertura no envenene la comparación entera.
    return { texto: '', motivo: 'red: ' + (e && e.message), clave: 'corte de red', reintentable: true, uso: null };
  }

  if (json.error) {
    const code = json.error.code;
    return {
      texto: '', uso: null,
      motivo: `api ${code || '?'}: ${json.error.message || 'error'}`,
      clave: `api ${code || '?'}`,
      reintentable: code === 429 || code === 503,
    };
  }

  // ── EL SILENCIO SE NOMBRA ──────────────────────────────────────────
  // Antes, todo lo que no traía texto se contaba como "sin texto". Un
  // bloqueo del filtro de seguridad, un MAX_TOKENS y una respuesta vacía
  // se veían iguales, y son tres cosas que se arreglan en tres sitios
  // distintos. Es la misma regla que mensajeErrorFoto(): el dato que
  // hace falta para no volver a adivinar va DENTRO del mensaje.
  const cand = json.candidates?.[0];
  const fin = cand?.finishReason || '';
  const bloqueoEntrada = json.promptFeedback?.blockReason || '';
  const texto = (cand?.content?.parts || [])
    .filter(p => !p.thought && p.text).map(p => p.text).join('').trim()
    .replace(/^["'“]|["'”]$/g, '').trim();

  if (!texto) {
    const motivo = bloqueoEntrada ? `bloqueo en la entrada (${bloqueoEntrada})`
      : fin ? `sin texto · finishReason=${fin}`
      : 'sin texto y sin motivo declarado';
    const riesgos = (cand?.safetyRatings || [])
      .filter(r => r.blocked || (r.probability && r.probability !== 'NEGLIGIBLE'))
      .map(r => `${r.category}=${r.probability}`).join(' ');
    return {
      texto: '', uso: json.usageMetadata || null, fin, bloqueoEntrada,
      motivo: motivo + (riesgos ? ' · ' + riesgos : ''),
      // La clave del recuento se decide AQUÍ, donde se sabe la causa. Si
      // se dedujera después recortando el texto del motivo, "sin texto ·
      // finishReason=MAX_TOKENS" volvería a colapsar en "sin texto" —
      // que es exactamente el silencio que este cambio viene a quitar.
      clave: bloqueoEntrada ? `bloqueo de entrada (${bloqueoEntrada})`
        : fin ? `finishReason=${fin}`
        : 'sin texto y sin motivo declarado',
      reintentable: false,
    };
  }
  return { texto, motivo: null, reintentable: false, uso: json.usageMetadata || null, fin, bloqueoEntrada };
}

// Espera creciente, como centro-envio.js. Un 429 no es un fallo
// definitivo: es un fallo con hora.
async function generarConEspera(caso, intentos = 3) {
  let ultimo = null;
  for (let i = 1; i <= intentos; i++) {
    ultimo = await generar(caso);
    if (!ultimo.reintentable) return ultimo;
    if (i < intentos) {
      const espera = Math.min(2000 * i, 10000);
      process.stdout.write(`(espera ${espera / 1000}s) `);
      await new Promise(r => setTimeout(r, espera));
    }
  }
  return ultimo;
}

// Precios de gemini-3.5-flash-lite, USD por millón de tokens (ficha
// oficial de Google, julio 2026). Antes decían 0.10 / 0.40, que eran de
// una familia anterior: el costo por mensaje salía seis veces más barato
// de lo real. Si se cambia de modelo con --modelo, ESTOS NÚMEROS YA NO
// VALEN y el arnés lo avisa abajo.
const USD_IN = 0.30, USD_OUT = 2.50;

// ── CORRIDA ────────────────────────────────────────────────────────────────
// Orden diagonal, no por cliente. Antes `--n 12` cortaba los doce
// primeros de una lista agrupada por cliente y solo veía a dos personas,
// nunca al de ruta —que es el que más ha roto cosas—. Así, los primeros
// seis casos traen los seis clientes y las seis combinaciones.
const casos = [];
for (let desfase = 0; desfase < COMBOS.length; desfase++) {
  for (let i = 0; i < CLIENTES.length; i++) {
    casos.push(construirCaso(CLIENTES[i], COMBOS[(i + desfase) % COMBOS.length]));
  }
}

// ── --etiquetas: qué bloques existen HOY ───────────────────────────────
if (SOLO_ETIQUETAS) {
  const vistas = new Map();
  for (const c of casos) for (const e of c.etiquetasDisponibles) vistas.set(e, (vistas.get(e) || 0) + 1);
  console.log(`\n=== BLOQUES DEL PROMPT · ${casos.length} casos ===\n`);
  for (const [e, n] of [...vistas].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(n).padStart(3)}/${casos.length}  [${e}]`);
  }
  console.log('\n  Se recorta cualquiera con:  --sin "NOMBRE DEL BLOQUE"\n');
  process.exit(0);
}

// ── LA GUARDIA QUE FALTABA ─────────────────────────────────────────────
// Una palanca que no recorta en NINGÚN caso del lote no es un
// experimento: es una etiqueta. Aquí se muere, y con la lista de lo que
// sí existe, para que la corrección sea de un vistazo y no de una
// investigación.
if (PALANCAS.length) {
  const cortesPorPalanca = new Map(PALANCAS.map(p => [p.toUpperCase(), 0]));
  for (const c of casos) for (const e of c.cortadas) {
    cortesPorPalanca.set(e.toUpperCase(), (cortesPorPalanca.get(e.toUpperCase()) || 0) + 1);
  }
  const muertas = [...cortesPorPalanca].filter(([, n]) => n === 0).map(([p]) => p);
  if (muertas.length) {
    const vistas = new Set();
    for (const c of casos) for (const e of c.etiquetasDisponibles) vistas.add(e);
    console.error(`\n[eval] estas palancas no recortaron NADA en ninguno de los ${casos.length} casos:`);
    for (const m of muertas) console.error(`         [${m}]`);
    console.error('       El prompt de hoy tiene estos bloques:');
    for (const e of [...vistas].sort()) console.error(`         [${e}]`);
    console.error('       Nada que medir. Se aborta antes de gastar cuota.\n');
    process.exit(1);
  }
  console.log('\n  Recorte comprobado:');
  for (const [p, n] of cortesPorPalanca) console.log(`    [${p}] recortado en ${n}/${casos.length} casos`);
}

const limite = parseInt(valor('n', String(casos.length)), 10) || casos.length;
const aCorrer = casos.slice(0, limite);

console.log(`\n=== EVAL DEL MOTOR · ${aCorrer.length} casos · ${MODELO} ===`);
// La variante lleva TODAS las palancas. Antes --sin-limites se rotulaba
// "prompt completo", y una instantánea guardada con ese nombre habría
// servido de base para comparar contra el prompt de verdad.
const variante = PALANCAS.length ? 'sin ' + PALANCAS.join(' + sin ') : 'prompt completo';
console.log(`Variante: ${variante}`);
console.log(`Config:   ${JSON.stringify(GEN_CFG)}`);
if (MODELO !== MODELOS_REDACCION[0]) {
  console.log(`OJO:      el costo se calcula con la tarifa de ${MODELOS_REDACCION[0]}, no la de ${MODELO}.`);
}
console.log('');

const resultados = [];
let tokIn = 0, tokOut = 0, errores = 0;
const salida = [];
const porMotivo = {};

for (let i = 0; i < aCorrer.length; i++) {
  const caso = aCorrer[i];
  process.stdout.write(`  [${String(i + 1).padStart(2)}/${aCorrer.length}] ${caso.etiqueta} … `);
  const { texto, motivo, clave, uso, fin } = await generarConEspera(caso);
  if (uso) { tokIn += uso.promptTokenCount || 0; tokOut += uso.candidatesTokenCount || 0; }
  if (!texto) {
    errores++;
    const k = clave || 'sin motivo declarado';
    porMotivo[k] = (porMotivo[k] || 0) + 1;
    console.log('ERROR: ' + motivo);
    salida.push(`--- ${caso.etiqueta}\nSIN MENSAJE · ${motivo}\n`);
    continue;
  }
  const v = validarSalidaIA(texto, caso.opciones);
  resultados.push({ texto, opciones: caso.opciones });
  salida.push(`--- ${caso.etiqueta}${fin && fin !== 'STOP' ? ` (finishReason=${fin})` : ''}\n${v.resumen}\n\n${texto}\n`);
  console.log(v.criticos.length ? '⛔' : (v.avisos.length ? '⚠️' : '✅'));
  // Sin esta pausa, 36 casos seguidos chocan con el límite por minuto y la
  // mitad del lote vuelve como 429 — que se contaría como fallo del prompt.
  await new Promise(r => setTimeout(r, 1200));
}

const p = puntuarLote(resultados);
const costo = (tokIn / 1e6) * USD_IN + (tokOut / 1e6) * USD_OUT;

console.log('\n───────────────────────────────────────────');
console.log(`  Generados      ${resultados.length}${errores ? `  (${errores} sin mensaje)` : ''}`);
console.log(`  Limpios        ${p.limpios}/${p.total}`);
console.log(`  Con críticos   ${p.conCriticos}  (${p.tasaCriticos}%)`);
console.log(`  Con avisos     ${p.conAvisos}`);
console.log(`  Tokens         ${tokIn.toLocaleString('es-MX')} entrada · ${tokOut.toLocaleString('es-MX')} salida`);
console.log(`  Costo aprox.   $${costo.toFixed(4)} USD  (~$${(costo / Math.max(1, resultados.length)).toFixed(5)} por mensaje)`);

if (errores) {
  console.log('\n  Por qué no salió mensaje:');
  for (const [m, n] of Object.entries(porMotivo)) console.log(`    ${String(n).padStart(3)}  ${m}`);
  console.log('    (un bloqueo del filtro NO es un fallo del prompt: no cuenta como regla rota)');
}

console.log('\n  Reglas que fallaron:');
const reglas = Object.entries(p.porRegla);
if (!reglas.length) console.log('    ninguna');
for (const [regla, n] of reglas) console.log(`    ${String(n).padStart(3)}  ${regla}`);

writeFileSync('eval-salida.txt', salida.join('\n'), 'utf-8');
console.log('\n  Mensajes completos en eval-salida.txt');

// ── GUARDAR / COMPARAR ─────────────────────────────────────────────────────
const instantanea = {
  variante, modelo: MODELO, fecha: new Date().toISOString(),
  n: p.total, limpios: p.limpios, tasaCriticos: p.tasaCriticos,
  porRegla: p.porRegla, porMotivo, sinMensaje: errores, tokIn, tokOut, costo,
};
if (GUARDAR) {
  writeFileSync(`eval-${GUARDAR}.json`, JSON.stringify(instantanea, null, 2), 'utf-8');
  console.log(`  Guardado como eval-${GUARDAR}.json`);
}
if (CONTRA && existsSync(`eval-${CONTRA}.json`)) {
  const base = JSON.parse(readFileSync(`eval-${CONTRA}.json`, 'utf-8'));
  const d = (a, b) => { const x = b - a; return (x > 0 ? '+' : '') + x.toFixed(1); };
  console.log(`\n=== CONTRA "${CONTRA}" (${base.variante}) ===`);
  // Comparar dos corridas de la misma variante casi siempre es un error
  // de dedo, y es justo el error que dejaba pasar el arnés viejo.
  if (base.variante === variante) {
    console.log('  OJO: la base y esta corrida son LA MISMA VARIANTE. No hay nada que comparar.');
  }
  if (base.modelo !== MODELO) console.log(`  OJO: la base es de ${base.modelo} y esto es ${MODELO}.`);
  console.log(`  Tasa de críticos   ${base.tasaCriticos}%  →  ${p.tasaCriticos}%   (${d(base.tasaCriticos, p.tasaCriticos)} pts)`);
  console.log(`  Tokens de entrada  ${base.tokIn.toLocaleString('es-MX')}  →  ${tokIn.toLocaleString('es-MX')}`);
  const todas = new Set([...Object.keys(base.porRegla), ...Object.keys(p.porRegla)]);
  for (const r of todas) {
    const a = base.porRegla[r] || 0, b = p.porRegla[r] || 0;
    if (a !== b) console.log(`  ${r.padEnd(14)} ${a} → ${b}`);
  }
  console.log('\n  OJO: con pocos casos una diferencia de 1 o 2 es ruido, no señal.');
  console.log('  Para decidir un cambio de prompt corre el set completo dos veces por variante.');
}
console.log('');
