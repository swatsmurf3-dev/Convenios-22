#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────────
// variedad-real.mjs — ¿DE VERDAD sale distinto, o solo hay pools grandes?
//
// POR QUÉ EXISTE. Las herramientas que ya hay miden los pools por
// separado: cuántos elementos tienen, si alguno no se alcanza, si el
// sorteo sortea. Todas pasan. Y aun así los mensajes pueden salir
// iguales, porque ninguna contesta las dos preguntas que se hacen desde
// la calle:
//
//   1. Toco el MISMO botón dos veces seguidas — ¿sale otro mensaje?
//   2. Cambio de chip — ¿el prompt se mueve, o el chip es decorativo?
//
// Un pool de nueve donde uno gana el 60% de las tiradas mide "nueve" en
// cualquier conteo y se siente como uno. Lo que importa no es cuántos
// hay: es la PROBABILIDAD DE CALCA — qué tan seguido dos tiradas caen en
// lo mismo. Eso es sum(p²), y es lo que se mide aquí.
//
// CÓMO ENCUENTRA LAS PIEZAS. No las busca por su nombre. La primera
// versión de esta herramienta buscaba "Ábrelo así" y "Para cerrar", y la
// notificación formal dice "El documento recorre este orden" y "Cierra
// solicitando": daba 100% de calca en una rama que sí rota. Una regex
// por nombre deja de encontrar la pieza el día que alguien renombra la
// sección, y entonces esto mide un cero y aprueba.
//
// Así que se hace al revés: se tira N veces con los MISMOS chips y las
// piezas rotativas son, por definición, los renglones que cambian.
// Funciona igual en los seis generadores y sobrevive a que se renombre
// cualquier cosa.
//
//   A · calca con los mismos chips
//   B · sensibilidad de cada chip, con el azar congelado
//   C · reparto: no cuántos hay, sino cuánto se lleva el que más sale
//
// El azar se congela poniendo Math.random en una constante: toda pieza
// cae en el mismo índice de su pool, la comparación queda pareada, y lo
// único que cambia entre dos prompts es el chip.
// ─────────────────────────────────────────────────────────────────────
import * as A from '../netlify/functions/armar-prompt.mjs';

const CLIENTE = {
  nombre: 'RAFAEL CONTRERAS GONZALEZ', numCliente: '01-01-09305-1774743',
  cuotaSemanal: 685, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611',
};
const FIRMA = { nombreGestor: 'Ubaldo', firmaTel: '8341600611', telefono: '8341600611' };

const dir = await import('../www/ia-nucleo-dir.js');
const neg = await import('../www/ia-nucleo-neg.js');

// ── LOS EJES SON LOS QUE MANDA LA PANTALLA, NO LOS QUE PARECEN ───────
// Primera versión de esto: se dieron por buenos los catálogos con nombre
// parecido y salieron dos falsas alarmas.
//
//   · Mensajes Directos NO llama a `armarDirecto`. Manda tipo:'cobranza'
//     con variante:'libre', y su chip "escena" guarda valores de
//     SITUACIONES_V2, no de ESCENAS_DIR2 (ver la nota de v253 en
//     ia-directos.js). Medirlo con ESCENAS_DIR2 daba "el chip no mueve
//     nada" cuando lo que no existía era el camino.
//   · Negociación no tiene chip de presión. Tiene margen.
//
// Regla: el eje se copia del cuerpo que la pantalla mete en el fetch.
const GEN = [
  {
    nombre: 'cobranza · ficha',
    // Sin `objetivo`: el chip se retiró en v312 por inerte. La sección D
    // comprueba que no vuelva a aparecer en pantalla sin llegar al prompt.
    ejes: { etapa:['visita','seguimiento','notificacion'],
            tono:['suave','media','alta'], extension:['corto','normal','detallado'],
            solucion:['auto','abono','plan','liquidacion','reestructura'],
            relacion:['deudor'], perfil:['buena','regular','batallozo'] },  // el recado no tiene pools que medir
    arma: c => A.armarCobranza({ cliente: CLIENTE, memoria: {},
      opciones: { variante:'ficha', incluirMonto:true, montoManual:2056, atraso:3, ...FIRMA, ...c } }),
  },
  {
    nombre: 'cobranza · panel v2',
    ejes: { etapa:['visita','seguimiento','notificacion'], objetivo:['hoy','salida'],
            tono:['suave','media','alta'], extension:['corto','normal','largo'],
            perfil:['buena','regular','batallozo'] },
    arma: c => A.armarCobranza({ cliente: CLIENTE, memoria: {},
      opciones: { variante:'v2', incluirMonto:true, montoManual:2056, atraso:21, ...FIRMA, ...c } }),
  },
  {
    // Mensajes Directos: mismo motor que la ficha, sin expediente.
    nombre: 'directos (libre)',
    ejes: { etapa:['visita','seguimiento','notificacion'],
            tono:['suave','media','alta'], extension:['corto','normal','detallado'],
            solucion:['auto','abono','plan','liquidacion','reestructura'],
            relacion:['deudor'] },  // idem: ver invariantes.mjs · N
    arma: c => A.armarCobranza({ cliente: { ...CLIENTE, numCliente:'' }, memoria: {},
      opciones: { variante:'libre', sinCuenta:true, incluirMonto:true, montoManual:2056,
                  atraso:14, perfil:null, ...FIRMA, ...c } }),
  },
  {
    nombre: 'negociación',
    ejes: { respuesta:(neg.RESPUESTAS_NEG2||[]).map(x=>x.v),
            // MARGENES_NEG2 no se exporta: vive suelto en ia-negociacion.js,
            // que es pantalla y no se puede importar aquí. Se copian los
            // valores y `invariantes` comprueba que sigan siendo éstos.
            margen:['flexible','abono','pax'],
            extension:['corto','normal','detallado'],
            perfil:['buena','regular','batallozo'] },
    arma: c => A.armarNegociacion({ cliente: CLIENTE, memoria: {},
      opciones: { incluirMonto:true, montoManual:2056, ofertaPax:'Liquidación de 2,056 en una exhibición, vigencia hoy',
                  detalle:'me quedé sin trabajo la semana pasada', ...FIRMA, ...c } }),
  },
  {
    nombre: 'tanda (sms)',
    // SIN EJE DE EXTENSION (v316). No es que se le haya olvidado: la tanda
    // ya no dibuja ese chip. extensionEfectivaIA le pone piso a la
    // notificacion y techo al resto, asi que las tres bandas daban el
    // mismo prompt — 0% medido aqui, que fue lo que lo delato. Declararlo
    // como eje seguiria marcandolo mudo para siempre.
    //
    // El dia que BANDA_MAX_CHAT_IA deje de ser 'corto', esta linea vuelve
    // con el chip.
    ejes: { etapa:['visita','seguimiento','ultima','notificacion'],
            tono:['formal','cercano','firme','empatico'] },
    arma: c => A.armarSms({ cliente: CLIENTE, opciones: { ...FIRMA, ...c } }),
  },
];

// ── Utilidades ───────────────────────────────────────────────────────
const texto = p => String((p && (p.systemPrompt || p.system)) || '');
const cuenta = arr => { const m = new Map(); for (const x of arr) m.set(x, (m.get(x)||0)+1); return m; };
// CALCA SIN SESGO. La forma obvia —sum((n/N)²)— sobreestima en ~1/N:
// con 16 tiradas infla seis puntos, y un pool honrado de cuatro (25%
// real) cruzaba el umbral del 30% y salía marcado. Una herramienta que
// avisa en falso enseña a ignorar sus avisos, que es justo lo que se
// dijo del cartel de retraso que hubo que quitar.
// La versión sin sesgo cuenta PARES: de las N(N-1) parejas ordenadas de
// tiradas distintas, cuántas cayeron en lo mismo.
const calca = m => {
  const t = [...m.values()].reduce((a,b)=>a+b,0);
  if (t < 2) return 1;
  return [...m.values()].reduce((a,n)=>a+n*(n-1),0) / (t*(t-1));
};
const pct = x => (x*100).toFixed(0)+'%';

// El prompt partido por su cabecera de sección. El título se recorta
// para que quepa en la tabla; el recorte no junta dos secciones porque
// se toma antes del guion largo, que es donde empieza la coletilla.
function secciones(t) {
  const out = new Map();
  let actual = '(cabeza)';
  for (const linea of t.split('\n')) {
    const h = linea.match(/^\[([^\]]{1,70})\]/);
    if (h) actual = h[1].split(/ [—-] /)[0].trim().slice(0, 26);
    out.set(actual, (out.get(actual) || '') + linea + '\n');
  }
  return out;
}

const combos = ejes => {
  let out = [{}];
  for (const k of Object.keys(ejes)) out = out.flatMap(c => ejes[k].map(v => ({ ...c, [k]: v })));
  return out;
};
const muestra = (arr, n) => {
  if (arr.length <= n) return arr;
  const paso = arr.length / n;
  return Array.from({ length: n }, (_, i) => arr[Math.floor(i * paso)]);
};

const REP = Number(process.env.REP || 40);
const MAX_COMBOS = Number(process.env.MAX_COMBOS || 120);
const KS = [0.03, 0.17, 0.31, 0.44, 0.58, 0.71, 0.85, 0.96];
const RANDOM_REAL = Math.random;

const ROTATIVAS = new Map();   // generador → secciones que rotan con los chips quietos
let problemas = 0;
const UMBRAL = 0.30;   // 30% de calca = uno de cada tres mensajes repite pieza
const SERIE  = 6;      // mensajes que llega a recibir un mismo cliente

// ── UNA RAMA DE DOS NO ES UNA BOLSA PEQUEÑA (v352) ───────────────────
// EL PUNTO CIEGO QUE ESTO CIERRA. La herramienta salta las secciones
// que NO cambian (`distintos === 1 → continue`) y suspende a las que
// cambian por encima del 30% de calca. Entre las dos reglas queda un
// hueco: una sección con UN solo texto pasa invisible, y esa misma
// sección, el día que gana un segundo texto, suspende — porque dos
// valores al 50/50 dan 50% de calca por aritmética, no por diseño.
// O sea que la herramienta premiaba lo estático y castigaba la mejora.
// Salió a la luz en la v352 y las cuatro secciones de abajo pasaron de
// invisibles a cuatro suspensos, habiendo mejorado.
//
// LAS CUATRO SE DECLARAN POR NOMBRE, no se deduce «dos valores = rama».
// Deducirlo dejaría pasar una bolsa de once aperturas que se hubiera
// desplomado a dos, que es justo el fallo que esta herramienta existe
// para cazar. Declaradas, cualquier OTRA sección que caiga a dos sigue
// suspendiendo.
//
// Y no se dejan sin vigilar: para una rama la pregunta no es la calca
// —dos caminos no bajan del 50%— sino si los DOS se recorren. Si el
// sorteo se rompe y uno se lleva el 100%, el equilibrio lo caza.
const RAMAS_BINARIAS = new Set(['LÍMITES INQUEBRANTABLES', 'VOZ', 'CADENCIA', 'ASÍ NO']);
const RAMA_MIN = 0.25, RAMA_MAX = 0.75;   // reparto admisible de la rama

console.log(`\nvariedad real · ${REP} tiradas × hasta ${MAX_COMBOS} combinaciones por generador`);
if (REP < 20) console.log('  ⚠ con menos de 20 tiradas el reparto es ruido: sirve para ver que corre, no para concluir.');
console.log('');

// ═════ A · MISMOS CHIPS, DOS VECES ═══════════════════════════════════
console.log('── A · calca tocando el MISMO botón dos veces ──');
console.log('   calca = probabilidad de que dos mensajes seguidos vean lo mismo.');
console.log(`   ≈n/${SERIE} = piezas distintas esperadas en una serie de ${SERIE} al mismo cliente.\n`);

for (const g of GEN) {
  const cs = muestra(combos(g.ejes), MAX_COMBOS);
  const porSeccion = new Map();
  let calcaEntera = 0, supRot = 0;
  const peor = { q: 0 };

  for (const c of cs) {
    const tiradas = Array.from({ length: REP }, () => texto(g.arma(c)));
    calcaEntera += calca(cuenta(tiradas));

    const conteo = new Map();
    for (const t of tiradas) for (const l of new Set(t.split('\n'))) conteo.set(l, (conteo.get(l)||0)+1);
    const lineas = tiradas[0].split('\n').length;
    supRot += [...conteo.values()].filter(n => n < REP).length / Math.max(1, lineas);

    const secs = tiradas.map(secciones);
    for (const n of new Set(secs.flatMap(s => [...s.keys()]))) {
      const vals = secs.map(s => s.get(n) || '');
      const distintos = new Set(vals).size;
      if (distintos === 1) continue;
      const q = calca(cuenta(vals));
      if (!porSeccion.has(n)) porSeccion.set(n, []);
      porSeccion.get(n).push(q);
      if (!ROTATIVAS.has(g.nombre)) ROTATIVAS.set(g.nombre, new Set());
      ROTATIVAS.get(g.nombre).add(n);
      if (q > peor.q) { peor.q = q; peor.sec = n; peor.combo = c; peor.n = distintos; }
    }
  }

  console.log(`  ${g.nombre}  ·  ${cs.length} combinaciones medidas`);
  console.log(`      superficie que rota: ${pct(supRot/cs.length)} de los renglones` +
              `   ·   prompt entero idéntico: ${pct(calcaEntera/cs.length)}`);
  const filas = [...porSeccion.entries()]
    .map(([n, v]) => [n, v.reduce((a,b)=>a+b,0)/v.length, Math.max(...v), v.length])
    .sort((a,b) => b[1]-a[1]);
  if (!filas.length) {
    console.log('      ✗ NINGUNA sección rota: con los mismos chips el prompt es siempre idéntico');
    problemas++;
  }
  for (const [n, m, mx, veces] of filas) {
    const esRama = RAMAS_BINARIAS.has(n);
    const mal = !esRama && m > UMBRAL;
    const enSerie = Math.min(SERIE, 1/m);
    console.log(`      ${mal?'✗':esRama?'⑂':'·'} ${n.padEnd(26)} calca ${pct(m).padStart(4)}` +
                `  peor ${pct(mx).padStart(4)}  ≈${enSerie.toFixed(1)}/${SERIE}` +
                `  (rota en ${veces}/${cs.length})` + (esRama ? '  [rama de dos]' : ''));
    if (mal) problemas++;
  }
  if (peor.sec) {
    console.log(`      peor caso: ${Object.values(peor.combo).join('/')}` +
                ` → «${peor.sec}» solo ${peor.n} valores, calca ${pct(peor.q)}`);
  }
  console.log('');
}

// ═════ B · ¿EL CHIP MUEVE ALGO? ══════════════════════════════════════
console.log('── B · sensibilidad de cada chip (azar congelado) ──');
console.log('   Se prueba en varios contextos, no solo en uno: un chip puede mover');
console.log('   mucho en una situación y nada en otra, y eso hay que verlo.\n');

for (const g of GEN) {
  const todos = combos(g.ejes);
  console.log(`  ${g.nombre}`);
  for (const eje of Object.keys(g.ejes)) {
    const vals = g.ejes[eje];
    if (vals.length < 2) continue;
    const contextos = muestra(todos, 12);
    let suma = 0, pares = 0, ctxCiego = 0;
    for (const ctx of contextos) {
      let ciegoAqui = true;
      for (const k of KS) {
        Math.random = () => k;
        const ts = vals.map(v => texto(g.arma({ ...ctx, [eje]: v })));
        for (let i=0;i<ts.length;i++) for (let j=i+1;j<ts.length;j++) {
          const a = new Set(ts[i].split('\n')), b = new Set(ts[j].split('\n'));
          let dif = 0;
          for (const l of a) if (!b.has(l)) dif++;
          for (const l of b) if (!a.has(l)) dif++;
          suma += dif/(a.size+b.size); pares++;
          if (dif) ciegoAqui = false;
        }
      }
      if (ciegoAqui) ctxCiego++;
    }
    Math.random = RANDOM_REAL;
    const medio = suma/pares;
    const marca = ctxCiego === contextos.length ? '✗' : medio < 0.02 ? '~' : '·';
    const nota = ctxCiego === contextos.length ? '  ← NO MUEVE NADA EN NINGÚN CONTEXTO'
               : ctxCiego ? `  ← no mueve nada en ${ctxCiego}/${contextos.length} contextos` : '';
    console.log(`      ${marca} ${eje.padEnd(11)} ${vals.length} valores → cambia ${pct(medio).padStart(4)} del prompt${nota}`);
    if (ctxCiego === contextos.length) problemas++;
  }
  console.log('');
}

// ═════ C · REPARTO ═══════════════════════════════════════════════════
// SOLO las secciones que rotan con los chips QUIETOS. Una sección que
// cambia porque cambió el chip no es una pieza sorteada: contarla aquí
// marcaba [LÍMITES INQUEBRANTABLES] como defecto por salir el 67% de las
// veces, cuando ese 67% es sencillamente el reparto de los chips.
console.log('── C · reparto de las piezas sorteadas ──');
console.log('   Se busca la que se lleva más de la mitad: ésa es la que hace que');
console.log('   los mensajes suenen igual aunque el pool sea grande.\n');

for (const g of GEN) {
  const cs = muestra(combos(g.ejes), MAX_COMBOS);
  const global = new Map();
  for (const c of cs) for (let r = 0; r < Math.max(10, REP>>1); r++) {
    for (const [n, v] of secciones(texto(g.arma(c)))) {
      if (!global.has(n)) global.set(n, []);
      global.get(n).push(v);
    }
  }
  const filas = [];
  for (const [n, vals] of global) {
    if (!ROTATIVAS.get(g.nombre)?.has(n)) continue;   // depende del chip, no del sorteo
    const m = cuenta(vals);
    if (m.size === 1) continue;
    filas.push([n, m.size, Math.max(...m.values())/vals.length]);
  }
  filas.sort((a,b) => b[2]-a[2]);
  console.log(`  ${g.nombre}`);
  for (const [n, k, top] of filas) {
    // ── AQUÍ LA RAMA SOLO MANDA SI DE VERDAD HAY DOS (v352) ────────
    // La sección A congela los chips, así que lo único que mueve estas
    // cuatro secciones es el sorteo: dos valores. La sección C agrega
    // por ENCIMA de los chips, y ahí la misma sección tiene cinco o
    // nueve textos porque la extensión y la etapa también la cambian.
    // Tratarla como rama en ese caso la suspendía por no tener dos
    // valores, que es lo contrario de lo que se quiere vigilar.
    //
    // Con dos valores se le mira el equilibrio del sorteo; con más,
    // vuelve a mandar la regla normal de reparto, que es la que sabe
    // leer una bolsa.
    if (RAMAS_BINARIAS.has(n) && k === 2) {
      const desequilibrada = top < RAMA_MIN || top > RAMA_MAX;
      console.log(`      ${desequilibrada?'✗':'⑂'} ${n.padEnd(26)} ${String(k).padStart(3)} textos distintos · el más frecuente ${pct(top)}` +
                  (desequilibrada ? '  ← rama desequilibrada' : '  [rama de dos, repartida]'));
      if (desequilibrada) problemas++;
      continue;
    }
    const marca = top > 0.5 ? '✗' : top > 0.35 ? '~' : '·';
    console.log(`      ${marca} ${n.padEnd(26)} ${String(k).padStart(3)} textos distintos · el más frecuente ${pct(top)}`);
    if (top > 0.5) problemas++;
  }
  console.log('');
}


// ═════ D · TODO CHIP DE TODA PANTALLA, CONTRA EL PROMPT ══════════════
// Ésta es la sección que existe por el fallo de v311. Las otras tres
// miden el prompt; ésta cruza el prompt CONTRA LA PANTALLA. Un chip
// inerte no se ve en ninguna medición del prompt —el prompt está
// perfecto, sencillamente no tiene ese eje— y solo se nota tocándolo en
// la calle y viendo salir lo mismo.
//
// MIRA LAS CINCO PANTALLAS, no solo la hoja nativa. La primera versión
// leía únicamente index.html y habría dado por limpias las de
// negociación, Directos y la tanda, que dibujan sus chips en su propio
// archivo y con otra sintaxis.
//
// La lista no se escribe a mano: se lee de lo que dibuja cada pantalla.
// Escrita a mano se queda atrás justo el día que importa.
import { readFileSync } from 'node:fs';

console.log('── D · chips que alguna pantalla dibuja ──\n');

// Cada pantalla se comprueba contra EL GENERADOR QUE ESA PANTALLA USA.
// Bastaba con "¿es eje de alguno?" y quedaba un hueco: `objetivo` sigue
// siendo eje del panel v2, así que un chip de objetivo devuelto a la
// ficha habría pasado por medido apoyándose en un generador que esa
// pantalla no llama.
const FUENTES = {
  'index.html':        ['cobranza · ficha', 'directos (libre)'],
  'ia-mensajes.js':    ['cobranza · panel v2'],
  'ia-directos.js':    ['directos (libre)'],
  'ia-negociacion.js': ['negociación'],
  'centro-envio.js':   ['tanda (sms)'],
};
const PATRONES = [
  /_msgCampoChipsTabla\(\s*'([^']+)'\s*,\s*'([^']*)'/g,   // hoja nativa
  /tipo:\s*'(?:chips|opciones)'\s*,\s*clave:\s*'([^']+)'(?:\s*,\s*etiqueta:\s*'([^']*)')?/g,
  // Solo dentro de un onclick: `v2dSet('resultado', …)` suelto en el JS
  // es una asignación, no un chip, y contarla inventaba pantalla.
  /onclick="window\.v2[nd]?Set\(\s*'([^']+)'/g,
];
const enPantalla = new Map();
for (const [f, gens] of Object.entries(FUENTES)) {
  let txt; try { txt = readFileSync(new URL('../www/'+f, import.meta.url), 'utf8'); } catch { continue; }
  for (const re of PATRONES) for (const m of txt.matchAll(re)) {
    const k = m[1];
    // `${campo}` es el nombre de la variable del ayudante que dibuja la
    // fila, no una clave. Contarlo daba un chip fantasma.
    if (!k || k.includes('${')) continue;
    if (!enPantalla.has(k)) enPantalla.set(k, { etiqueta: m[2] || '', donde: f, gens });
  }
}

// El mismo eje se llama distinto según la pantalla. Se traduce aquí en
// vez de renombrarlo en las pantallas: renombrar es tocar cinco archivos
// para que una herramienta quede contenta.
const ALIAS = { situacion:'etapa', escena:'etapa', presion:'tono', resultado:'objetivo', dijo:'contexto' };

// Chips que NO arman el prompt del mensaje, declarados uno a uno:
//   plantilla     elige entre IA y plantilla fija — decide si hay prompt
//   fuente        de dónde salen las cifras
//   zonas         a quién se le manda en la tanda
//   impDomPrevia  pantalla del importador, otro asunto
//   micZonasNuevas  las zonas que el importador del MIC dara de alta;
//                   se dibujan como chips solo para poder LEERLAS antes
//                   de escribir. No son una opcion: no se elige ninguna.
//   contexto      texto libre del gestor, no es un eje sorteable
//   cifra         cual de las dos cantidades viaja (requerido o sugerido)
//   grpAbsorbidas las colonias que el agrupador va a juntar; se dibujan
//                 como chips para poder LEERLAS antes de escribir y para
//                 que la ✕ saque una del grupo. Es catalogo de zonas, no
//                 redaccion: nunca llega a un prompt.
//
// 'cifra' merece su renglon. SI llega al prompt —cambia la [LEY] de
// montos entera— pero NO es un eje de redaccion: no hay variedad que
// medir en elegir cual de dos numeros se manda, igual que no la hay en
// el interruptor de incluir cifras. Lo que sí hay que vigilar de ese
// chip es que no aparezcan las dos cantidades a la vez y que ninguna
// instruccion contradiga a la elegida, y de eso se encarga
// herramientas/cifra-del-mensaje.mjs, que corre como paso propio.
const FUERA_DEL_PROMPT = new Set(['plantilla','fuente','zonas','impDomPrevia','micZonasNuevas','contexto','cifra','grpAbsorbidas']);
const ejesDe = new Map(GEN.map(g => [g.nombre, new Set(Object.keys(g.ejes))]));

let mudos = 0;
for (const [clave, info] of [...enPantalla].sort()) {
  const eje = ALIAS[clave] || clave;
  const et = info.etiqueta ? ` «${info.etiqueta}»` : '';
  const via = eje === clave ? '' : ` (= ${eje})`;
  if (FUERA_DEL_PROMPT.has(eje)) {
    console.log(`      · ${clave.padEnd(13)}${via} — no arma prompt, declarado aparte`); continue;
  }
  const suyos = info.gens.filter(n => ejesDe.get(n)?.has(eje));
  if (suyos.length) {
    console.log(`      · ${clave.padEnd(13)}${via}${et} — medido en ${suyos.join(', ')}`); continue;
  }
  console.log(`      ✗ ${clave.padEnd(13)}${via}${et} — LO DIBUJA ${info.donde} Y NO ES EJE DE ${info.gens.join(' ni ')}`);
  console.log('          o le falta eje en esta herramienta, o no llega al prompt.');
  mudos++;
}
problemas += mudos;
console.log(`\n      ${enPantalla.size} chips encontrados en ${Object.keys(FUENTES).length} pantallas\n`);

console.log(`════ PROBLEMAS: ${problemas} ════\n`);
process.exit(problemas ? 1 : 0);
