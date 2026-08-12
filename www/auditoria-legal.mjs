// ═══════════════════════════════════════════════════════════════
// auditoria-legal.mjs — los hechos verificados contra lo que se manda
// ═══════════════════════════════════════════════════════════════
//
// QUÉ HACE
// Junta TODO el texto que exportan los cuatro motores de prompt
// (ia-nucleo, -neg, -dir, -legal) y lo revisa contra los hechos legales
// que están verificados contra fuente oficial. Dos revisiones por hecho:
// que lo que debe estar esté, y que lo que no debe estar no aparezca.
//
// POR QUÉ EXISTE
// El pendiente decía "reescribir ETAPAS_IA con los hechos verificados",
// y al revisarlo resultó que no había nada que reescribir: los siete
// hechos ya se respetan. Lo que faltaba no era el arreglo, era la
// forma de COMPROBARLO — y de volver a comprobarlo cada vez que alguien
// toque una instrucción.
//
// Ahora es una prueba: se corre antes de entregar y avisa si un cambio
// de redacción rompió un límite legal sin querer.
//
// CÓMO SE CORRE
//     node www/auditoria-legal.mjs
//
// LO QUE NO CUBRE
// Solo revisa el texto de los prompts, no lo que el modelo escribe con
// ellos. Para eso está el guardrail (ia-guardrail.js), que revisa la
// salida. Son complementarios: este vigila las instrucciones, aquel
// vigila el resultado.
//
// PENDIENTES DE VERIFICAR (no se revisan aquí porque aún no están
// confirmados contra fuente oficial):
//   · artículos concretos de la Circular Única de Bancos sobre
//     subcontratación de la cobranza
//   · plazo de conservación del dato en las Sociedades de Información
//     Crediticia
// ═══════════════════════════════════════════════════════════════

// Rutas RELATIVAS a este archivo. Antes apuntaban a un directorio absoluto
// de una máquina que no es la tuya (y a la versión v122), así que esta
// auditoría no corría en ningún lado: fallaba en el import, antes de
// revisar un solo hecho. Con esto corre con `node www/auditoria-legal.mjs`
// desde la raíz del proyecto, y también desde el propio directorio www.
const [N,G,D,L] = await Promise.all(['ia-nucleo.js','ia-nucleo-neg.js','ia-nucleo-dir.js','ia-nucleo-legal.js']
  .map(f=>import('./'+f)));
const aplanar = (x) => {
  if (x == null) return '';
  if (typeof x === 'string') return x;
  if (typeof x === 'function') { try { return String(x()); } catch(e){ return ''; } }
  if (Array.isArray(x)) return x.map(aplanar).join('\n');
  if (typeof x === 'object') return Object.values(x).map(aplanar).join('\n');
  return String(x);
};
// TODO el texto exportado por los cuatro motores puros
const todo = [N,G,D,L].map(m => Object.values(m).map(aplanar).join('\n')).join('\n');

const revisiones = [
  ['Horario 8:00–21:00 (CONDUSEF, DOF 14-oct-2022)', /8:00 a 21:00/, /\b7:00\b|22:00 horas|de 7 a 22/],
  ['Terceros: solo deudor, aval u obligado solidario', /terceros ajenos al cr[ée]dito/i, /(d[ií]gale|av[ií]sele|comente) a su (esposa|familia|vecin)/i],
  ['Nada de amenazas vacías (CPF art. 284 Bis)', /nunca inventes|no amenaces/i, /(amenaza|adviértele) con (c[áa]rcel|denuncia penal|embargo)/i],
  ['Consecuencias reales, sin cifras inventadas', /intereses moratorios/, /tasa del \d|% de inter[ée]s mensual/],
  ['Esfuerzo, nunca resultado', /esfuerzo/i, /le garantizo que|se lo aseguro/i],
  ['Prescripción a 3 años (LGTOC 165, 166, 174)', /prescribe a los 3 años/, null],
  ['Domicilio: solo el proporcionado formalmente', /domicilio, tel[ée]fono o correo que el propio cliente/, null],
];
let mal = 0;
console.log('=== HECHOS LEGALES VERIFICADOS vs LO QUE VA EN LOS PROMPTS ===\n');
for (const [etq, debe, noDebe] of revisiones) {
  const hay = debe ? debe.test(todo) : true;
  const sobra = noDebe ? noDebe.test(todo) : false;
  const ok = hay && !sobra;
  if (!ok) mal++;
  console.log('  ' + (ok ? 'ok ' : 'MAL') + ' ' + etq);
  if (!hay) console.log('        FALTA en los prompts');
  if (sobra) console.log('        APARECE algo que no debería');
}
console.log('\n  ' + (mal ? mal + ' PUNTOS A CORREGIR' : 'los 7 hechos verificados, respetados') +
  '  (' + todo.length.toLocaleString('es-MX') + ' caracteres auditados)');
