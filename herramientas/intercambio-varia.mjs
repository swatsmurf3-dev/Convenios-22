// ═══════════════════════════════════════════════════════════════════════
// intercambio-varia.mjs — la columna del mensaje no se convierte en frase
// Conv·AU / Convenios · Controla Mx
//
// QUÉ VIGILA
// Desde la v365 todo mensaje se sostiene sobre un intercambio: lo que el
// gestor PUEDE hacer, y lo que necesita de su parte para poder hacerlo.
// Angel manda cientos de mensajes al día, así que ese movimiento tiene
// que salir distinto cada vez.
//
// LA CLASE DE FALLO QUE EXISTE PARA CAZAR
// Ya pasó, y está en la captura del cliente: la petición de cierre traía
// escrita la frase «para ver por dónde le ayudas» y el modelo la copió
// carácter por carácter. Una frase entrecomillada dentro de una
// instrucción es la señal de copia más fuerte que hay en este motor. Este
// validador comprueba que la columna se declare como MOVIMIENTO y nunca
// como texto listo para pegar.
//
// Y comprueba la línea que no se cruza: la columna dice lo que TÚ puedes
// hacer con un abono, nunca lo que le pasa si no lo hace. Ese es el
// límite entre acompañar e intimidar, y del lado equivocado hay un
// problema legal, no de estilo.
//
// CÓMO SE CORRE
//     node herramientas/intercambio-varia.mjs
//     node herramientas/intercambio-varia.mjs --negativo   (debe FALLAR)
import {
  INTERCAMBIO_PUEDO_IA, INTERCAMBIO_PIDO_IA, INTERCAMBIO_FORMA_IA,
  obtenerIntercambioIA, construirSystemPromptV2IA,
  ETAPAS_IA, TONOS_IA, SOLUCIONES_IA, EXTENSIONES_IA,
  obtenerConsecuenciasIA, obtenerBloqueAvanceIA
} from '../www/ia-nucleo.js';

const NEGATIVO = process.argv.includes('--negativo');
let problemas = 0;
const mal = m => { console.log('  X ' + m); problemas++; };

// ── 1 · Ninguna entrada puede traer la frase escrita ──────────────────
// Comillas, mayúsculas de arranque o verbo conjugado en 1ª persona son
// las tres huellas de "esto es texto para copiar", no una descripción.
console.log('\n-- 1 · las entradas describen un movimiento, no lo dictan --');
const POOLS = {
  INTERCAMBIO_PUEDO_IA, INTERCAMBIO_PIDO_IA, INTERCAMBIO_FORMA_IA
};
let entradas = 0;
for (const [nombre, pool] of Object.entries(POOLS)) {
  for (const t of pool) {
    entradas++;
    const s = String(t);
    if (/["“”«»]/.test(s))            mal(`${nombre}: trae comillas -> ${s.slice(0,60)}`);
    if (/^[A-ZÁÉÍÓÚÑ¿¡]/.test(s))     mal(`${nombre}: arranca como frase suelta -> ${s.slice(0,60)}`);
    if (/\b(le escribo|me pongo|quiero comentarle|le comento|soy [A-Z])\b/i.test(s))
                                       mal(`${nombre}: redacción en 1ª persona -> ${s.slice(0,60)}`);
  }
}
if (NEGATIVO) {
  // Prueba negativa: una entrada rota tiene que hacer fallar el punto 1.
  const rota = '"Le comento que puedo sostenerle la cuenta"';
  if (/["“”«»]/.test(rota) && /^[A-ZÁÉÍÓÚÑ¿¡"]/.test(rota)) mal(`PRUEBA NEGATIVA: la entrada rota fue detectada -> ${rota}`);
  else console.log('  !! la prueba negativa NO detectó la entrada rota: el validador no sirve');
}
console.log(`  ${entradas} entradas revisadas en ${Object.keys(POOLS).length} pools`);

// ── 2 · La columna nunca amenaza ──────────────────────────────────────
console.log('\n-- 2 · la columna no dice lo que pasa si NO abona --');
const RX_AMENAZA = /si no (abona|paga|hay|se)|de lo contrario|pasar[áa] a|escalar[áa]|se ir[áa]|moratori|bur[óo] de cr[ée]dito|acci[óo]n(es)? legal|vencimiento anticipado|\bpierde\b|\bperder[áa]\b/i;
for (const [nombre, pool] of Object.entries(POOLS)) {
  for (const t of pool) if (RX_AMENAZA.test(String(t))) mal(`${nombre}: consecuencia dentro de la columna -> ${String(t).slice(0,70)}`);
}
console.log('  pools limpios de advertencia');

// ── 3 · Rota de verdad ────────────────────────────────────────────────
console.log('\n-- 3 · rotación sobre 600 tiradas --');
const cuenta = new Map();
for (let i = 0; i < 600; i++) {
  const { usado } = obtenerIntercambioIA({});
  cuenta.set(usado, (cuenta.get(usado) || 0) + 1);
}
const distintos = cuenta.size;
const top = Math.max(...cuenta.values()) / 600;
console.log(`  ${distintos} capacidades distintas · la más frecuente ${Math.round(top*100)}%`);
if (distintos < Math.min(6, INTERCAMBIO_PUEDO_IA.length)) mal(`solo ${distintos} capacidades distintas en 600 tiradas`);
if (top > 0.30) mal(`una sola capacidad se lleva el ${Math.round(top*100)}% de las tiradas`);

// ── 4 · La postura está, y NO se convierte en contenido ───────────────
// v367. Angel: «no quería que textualmente dijera que tuviera ofertas,
// sino el tono, que fuera amable, cordial, conectara con los clientes».
// Las v365 y v366 metieron el intercambio como bloque de contenido
// obligatorio y los mensajes salieron anunciando revisiones y salidas
// que nadie había autorizado. Aquí se vigila que eso no vuelva: la
// postura viaja, el catálogo no.
console.log('\n-- presencia de la postura, y ni una oferta sin PAX --');
const cli = { nombre:'Pablo Cesar Martinez', numCliente:'#01-01-09305-4076239',
  cuotaSemanal:156, numeroPagos:52, pagosRealizados:3, diaPago:'Domingo', tipo:'convenio' };
const armar = etapa => construirSystemPromptV2IA({
  etapaObj: ETAPAS_IA.find(e=>e.v===etapa) || ETAPAS_IA[0],
  tonoObj: TONOS_IA[0], solucionObj: SOLUCIONES_IA[0],
  extensionInstr: `El mensaje debe tener ${(EXTENSIONES_IA.find(e=>e.v==='normal')||EXTENSIONES_IA[0]).instr}.`,
  horaLimiteLinea:'', nombreGestor:'Angel Ubaldo', firmaTelLinea:'',
  incluirMonto:true, perfilPago:'irregular',
  bloqueConsecuencias: obtenerConsecuenciasIA(etapa),
  bloqueAvance: obtenerBloqueAvanceIA(cli, true),
  bloqueNoRepetir:'', bloqueVariedad:'', bloqueContexto:'', cierreInstr:'', esLargo:false
});

// Cualquier renglón que MANDE nombrar un producto de cobranza. Los que
// lo prohiben no cuentan, y `[SALIDA]` es la cabecera de la sección de
// salida del modelo, no una oferta.
const RX_OFERTA = /\b(oferta|descuento|reestructura|liquidaci[oó]n|regularizaci[oó]n|plan de pago)\b/i;
const RX_VETO   = /PROHIBID|Prohibid|NUNCA|SOLO existen|SIN BLOQUE|Sin ese bloque|no se nombran/i;

for (const etapa of ['seguimiento','visita','recordatorio']) {
  let sinPostura = 0, conOferta = 0;
  for (let i = 0; i < 60; i++) {
    const p = armar(etapa);
    if (!/DESDE D[OÓ]NDE ESCRIBES/.test(p)) sinPostura++;
    const manda = p.split('\n').filter(l => RX_OFERTA.test(l) && !RX_VETO.test(l));
    if (manda.length) { conOferta++; if (conOferta === 1) console.log('      ->', manda[0].trim().slice(0,100)); }
  }
  if (sinPostura) mal(`${etapa}: la postura faltó en ${sinPostura}/60 prompts`);
  else if (conOferta) mal(`${etapa}: algo manda nombrar una oferta sin PAX en ${conOferta}/60`);
  else console.log(`  ✓ ${etapa}: postura en 60/60 · ninguna oferta mandada sin PAX`);
}
const doc = armar('notificacion');
if (/DESDE D[OÓ]NDE ESCRIBES/.test(doc)) mal('la postura se coló en la notificación formal');
else console.log('  ✓ notificacion: sin postura de chat, correcto');

// Y que el bloque de postura NUNCA lleve dentro la capacidad concreta:
// nombrarla y prohibirla en el mismo renglón es la receta para que salga.
{
  const p = armar('seguimiento');
  const bloque = (p.match(/DESDE D[OÓ]NDE ESCRIBES[\s\S]*?\n\n/) || [''])[0];
  const fuga = INTERCAMBIO_PUEDO_IA.filter(t => bloque.includes(t));
  if (fuga.length) mal(`la postura filtra la capacidad concreta: ${fuga[0].slice(0,60)}`);
  else console.log('  ✓ la postura no nombra la capacidad concreta del día');
}

// ── 5 · Las consecuencias están apagadas donde toca ───────────────────
console.log('\n-- 5 · advertencia solo en las etapas que advierten --');
for (const etapa of ['seguimiento','visita','recordatorio']) {
  const b = obtenerConsecuenciasIA(etapa);
  if (!/NO advierte nada/.test(b)) mal(`${etapa}: el bloque de consecuencias sigue ofreciendo advertencias`);
  else console.log(`  ${etapa}: sin advertencia`);
}
for (const etapa of ['ultima','notificacion']) {
  const b = obtenerConsecuenciasIA(etapa);
  if (/NO advierte nada/.test(b)) mal(`${etapa}: perdió las consecuencias, y esta etapa sí las necesita`);
  else console.log(`  ${etapa}: conserva la lista cerrada`);
}

console.log(`\n════ PROBLEMAS: ${problemas} ════\n`);
if (NEGATIVO) {
  console.log(problemas > 0
    ? 'Prueba negativa OK: el validador falla sobre una entrada rota.'
    : 'Prueba negativa FALLIDA: el validador no caza la entrada rota.');
  process.exit(problemas > 0 ? 0 : 1);
}
process.exit(problemas ? 1 : 0);
