// ═══════════════════════════════════════════════════════════════════════
// muletillas.mjs — una prohibición no le gana a trece instrucciones
// Conv·AU / Convenios · Controla Mx
//
// DE DÓNDE SALE
// v365. Se prohibió «quedo a sus órdenes» en la [LEY] y en la columna del
// ENCARGO, y salió igual en 6 de los 8 mensajes de la tanda de Angel. No
// era el modelo desobedeciendo: la fórmula estaba MANDADA en cuatro
// sitios más —la instrucción de extensión, el esqueleto del documento, el
// contraejemplo del cierre— y ESCRITA en nueve ejemplos. Una prohibición
// abstracta contra trece instrucciones concretas: gana la concreta, y
// está escrito en las reglas del proyecto desde hace meses.
//
// QUÉ VIGILA
// Que para cada muletilla vetada no quede NINGUNA fuente que la mande o
// la enseñe. No basta con que exista la prohibición: se cuenta el otro
// lado. Si una fórmula se veta, se veta en todas partes a la vez.
//
// EL DOCUMENTO FORMAL ESTÁ EXENTO a propósito: la notificación es una
// carta que se lee suelta, fuera de la conversación, y ahí ponerse a
// disposición en el pie es lo normal. Lo que se vigila es el chat.
//
//     node herramientas/muletillas.mjs
//     node herramientas/muletillas.mjs --negativo   (debe FALLAR)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const AQUI = dirname(fileURLToPath(import.meta.url));
const NEGATIVO = process.argv.includes('--negativo');

const FUENTES = ['../www/ia-nucleo.js', '../www/ia-directos.js', '../www/ia-negociacion.js']
  .map(f => [f, readFileSync(join(AQUI, f), 'utf8')]);

// Del guardrail se recorta SOLO el bloque de la lista. Mirando el archivo
// entero, cualquier mención en un comentario contaría como veto y este
// validador dejaría de servir para lo que existe.
const _gr = readFileSync(join(AQUI, '../www/ia-guardrail.js'), 'utf8');
const _mGr = _gr.match(/const MULETILLAS_QUEMADAS = \[([\s\S]*?)\n\];/);
if (!_mGr) { console.log('  X no se encontró MULETILLAS_QUEMADAS en ia-guardrail.js'); process.exit(1); }
const GUARDRAIL_LISTA = _mGr[1];

// Fórmulas retiradas del chat, con la versión que las sustituye.
const VETADAS = [
  // La conjugación se cubre entera A PROPÓSITO: la primera versión de
  // este validador solo miraba «quedo/estoy/me pongo» y dejó pasar «te
  // pones a sus órdenes», que era exactamente la forma que sobrevivía en
  // EXTENSIONES_IA. La cazó su propia prueba negativa.
  { rx: /(qued|est|pon|ponerse|ponerte)\w*\s+a\s+sus\s+[oó]rdenes|a\s+sus\s+[oó]rdenes/i, nombre: 'quedo a sus órdenes',        porque: 'ofrecimiento genérico: no cuesta nada y por eso no vale nada' },
  { rx: /para\s+ver\s+por\s+d[oó]nde\s+le\s+ayud/i,             nombre: 'para ver por dónde le ayudo', porque: 'anuncia la ayuda en vez de nombrarla' },
  { rx: /estoy\s+para\s+ayudarle/i,                              nombre: 'estoy para ayudarle',        porque: 'anuncia la ayuda en vez de nombrarla' },
  { rx: /\bmi\s+labor\s+(es|principal)/i,                        nombre: 'mi labor es…',               porque: 'el gestor hablando de su puesto: al cliente no le resuelve nada' },
  { rx: /(siga|sigue|quede|queda)\s+(a\s+mi\s+cargo|en\s+mis\s+manos)/i, nombre: 'sigue a mi cargo',   porque: 'adjudicarse la cuenta; el crédito es del banco' },
];

// Un renglón CUENTA COMO MANDATO salvo que sea prohibición, comentario o
// documento formal. Es el criterio inverso al de un veto: aquí lo que se
// busca es lo que sobrevivió, no lo que se escribió bien.
const esProhibicion = l => /PROHIBID|Prohibid|prohibid|NUNCA|^\s*\/\//.test(l);
const esDocumento   = l => /NOTIFICACI[OÓ]N|suscrito|Atentamente|PETICIONES_DOC|_DOC_IA|teléfono del pie|teléfono señalado/.test(l);

let problemas = 0;
const mal = m => { console.log('  X ' + m); problemas++; };

console.log('\n-- fórmulas retiradas del chat: ¿queda alguna fuente que las mande? --\n');
for (const v of VETADAS) {
  const hallazgos = [];
  for (const [archivo, txt] of FUENTES) {
    txt.split('\n').forEach((l, i) => {
      if (!v.rx.test(l)) return;
      if (esProhibicion(l) || esDocumento(l)) return;
      hallazgos.push(`${archivo.replace('../','')}:${i + 1}`);
    });
  }
  if (hallazgos.length) {
    mal(`«${v.nombre}» sigue mandada o enseñada en ${hallazgos.length} sitio(s): ${hallazgos.slice(0,6).join(' · ')}`);
    console.log(`      se retiró porque: ${v.porque}`);
  } else {
    console.log(`  ✓ «${v.nombre}» — sin fuentes vivas fuera del documento formal`);
  }
}

// ── El otro lado: que la prohibición exista de verdad ────────────────
console.log('\n-- y que cada una siga prohibida en alguna parte --');
for (const v of VETADAS) {
  // ── EL VETO YA NO VIVE EN EL PROMPT (v384) ────────────────────────
  // Se sacaron las cinco cadenas literales del prompt: escribirlas para
  // prohibirlas las metía en el contexto del modelo, y la presencia pesa
  // más que la negación. Ahora se cazan en ia-guardrail.js sobre el texto
  // YA devuelto, y solo la que de verdad salió viaja de vuelta en el
  // bloque de corrección.
  //
  // Así que este validador acepta las DOS formas de veto: la prohibición
  // escrita en un prompt (donde quede alguna) y la entrada en la lista
  // del guardrail. Lo que sigue vigilando es lo de siempre: que ninguna
  // se quede sin veto EN NINGÚN sitio.
  const prohibida = FUENTES.some(([, txt]) =>
    txt.split('\n').some(l => v.rx.test(l) && /PROHIBID|Prohibid|NUNCA|NO TE/.test(l)))
    || v.rx.test(GUARDRAIL_LISTA);
  if (!prohibida) mal(`«${v.nombre}» no está prohibida en ningún sitio: se retiró sin dejar veto`);
  else console.log(`  ✓ «${v.nombre}» tiene su veto escrito`);
}

// ── LA MARCA DEL GESTO NO PUEDE LLEGAR AL PROMPT ─────────────────────
// El sorteo del gesto de cortesía vive en `vozGestorIA`, no en la
// constante — escrito dentro del `const` se evaluaba una vez al cargar el
// módulo y los cientos de mensajes salían con el mismo gesto. La
// contrapartida es que hay una marca @GESTO@ que ALGUIEN tiene que
// sustituir, y si una rama nueva se olvida, la marca sale impresa en el
// mensaje del cliente. Se comprueban las cuatro ramas.
console.log('\n-- la marca del gesto de cortesía se sustituye en las 4 ramas --');
{
  const N = await import('../www/ia-nucleo.js');
  for (const previo of [false, true]) for (const corta of [false, true]) {
    const gestos = new Set(); let sinSustituir = 0;
    for (let i = 0; i < 200; i++) {
      const v = N.vozGestorIA({ previo, corta });
      if (/@GESTO@/.test(v)) sinSustituir++;
      const m = v.match(/la cortesía entra ([^.,]+)[.,]/);
      if (m) gestos.add(m[1]);
    }
    const et = `previo=${previo} corta=${corta}`;
    if (sinSustituir) mal(`${et}: la marca @GESTO@ llegó sin sustituir en ${sinSustituir}/200`);
    else if (gestos.size < 4) mal(`${et}: solo ${gestos.size} gestos distintos en 200 voces`);
    else console.log(`  ✓ ${et} — ${gestos.size} gestos distintos, sin marcas sueltas`);
  }
}

if (NEGATIVO) {
  const roto = 'instr:\'... pides una cosa y te pones a sus órdenes\'';
  if (VETADAS[0].rx.test(roto) && !esProhibicion(roto) && !esDocumento(roto))
    mal(`PRUEBA NEGATIVA: la línea rota fue detectada -> ${roto}`);
  else console.log('  !! la prueba negativa NO detectó la línea rota: el validador no sirve');
}

console.log(`\n════ PROBLEMAS: ${problemas} ════\n`);
if (NEGATIVO) {
  console.log(problemas > 0 ? 'Prueba negativa OK.' : 'Prueba negativa FALLIDA.');
  process.exit(problemas > 0 ? 0 : 1);
}
process.exit(problemas ? 1 : 0);
