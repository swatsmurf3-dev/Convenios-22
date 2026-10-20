// ─────────────────────────────────────────────────────────────────────
// ejemplos-angel.mjs — los ejemplos de Angel en el prompt (v460), sin red.
//
// Desde la v460 la IA escribe el cobro guiada por 3 o 4 de los 60 mensajes de
// Angel (netlify/lib/ejemplos-angel.mjs → promptAngel en prompt-gestor.mjs) y
// el banco de Angel (netlify/lib/banco-angel.mjs) queda de RESPALDO cuando la
// IA falla (armar-prompt.mjs, responderFinal). Esto comprueba, con Gemini
// simulado:
//   A · el prompt: 3 ejemplos en Normal, Corto (con «más breve») y al que le
//       molesta, 4 en Detallado, distintos y del tipo correcto (primer mensaje
//       o seguimiento según el historial del crudo; el seguimiento que
//       escribió el MODELO también cuenta; «hace un momento» solo si fue hace
//       poco; s11 y s30 solo de tarde), armados con SU cliente de ejemplo (no
//       con los datos de este), el gestor real y la franja (de noche «Buenas
//       noches»); ninguno en conflicto con el caso (con pago sugerido sin los
//       que no suponen la cantidad; con el paso en otro día o de noche sin los
//       que dicen que anda por la zona ahora ni «hoy»; p02 «acomodando» nunca;
//       al señor no los de la señorita; sin nombre, solo los de la cuenta sin
//       nombre); sin la base fija, los ángulos, «letra por letra», el cierre ni
//       la lista de lo que no dice; lo que el caso obliga DESPUÉS de los
//       ejemplos (pago sugerido, PAX, alternativa, nota, promesa, consecuencia
//       de Presión Alta, teléfono, sin monto); fuera del cobro, la v459
//   B · la rotación: 30 generaciones al mismo cliente sin repetir hasta agotar
//       y nunca dos seguidas con el mismo, regenerar trae otros, 40 clientes
//       del mismo día con aperturas repartidas, la palanca 'angel-ej:'
//       sobrevive a los mensajes por otra forma
//   C · la revisión de la forma nueva (vGestor v3): un modelo obediente que
//       reescribe un ejemplo para este cliente pasa en toda la matriz de chips
//       (con nota, oferta, sugerido, alternativa, Alta, teléfono, promesa, sin
//       monto, de noche…); la copia de un ejemplo da el aviso; los datos de un
//       cliente del ejemplo, «Angel» con García, sin cuenta o sin monto en el
//       primer mensaje, «quedo pendiente», el saludo o la despedida de otra
//       hora → crítico; las palabras que él usa pasan y lo demás de la lista
//       se sigue cazando; lo ya mandado sin la base (su presentación y su
//       despedida) no cuenta como repetido
//   D · el respaldo en el handler: 429, aborto a los 8,6 s (todo en menos de
//       10 s), una página HTML 5xx (res.ok), vacía, bloqueada, la revisión que
//       no pasa tras las vueltas y sin tiempo para la segunda → el banco dentro
//       de su alcance, con el motivo y «respaldo · id · porque: …»; la vuelta
//       del banco solo avanza si se usó; fuera del alcance, como en la v459;
//       solo_prompt da el prompt del modelo y respaldo.id
//   E · el interruptor: con CONVAU_EJEMPLOS=apagado nada sale con la forma
//       nueva y los bancos van primero (el de Angel y el de recados); fuera del
//       cobro y del recado, encendido = apagado byte por byte (salvo la palanca
//       'angel-ej:' arrastrada); encendido, el cierre que escribió el modelo
//       frena. Con la historia de git (sin --sin-historia): apagado = la v459
//       byte por byte en solo_prompt, el modo final y la llamada de siempre
//       (también los recados)
//   F · las cifras: la cuenta como la escribe Angel con numCliente con y sin
//       guiones no da «cifra que no se le dio»
// FASE 2 · EL RECADO A UNA REFERENCIA (los 31 del banco de recados como
// ejemplos: planDelRecado en recados-banco.mjs → promptRecadoAngel; el recado
// del banco es el respaldo):
//   G · el prompt: 4 ejemplos en favor Normal o Detallado, 3 en Corto y en
//       teléfono muerto, quedó de avisarle y cierre; del modo, la guía (el
//       respaldo) primero, armados con NOMBRES DE EJEMPLO (nunca los de verdad
//       ni los apellidos de la referencia), el gestor real (García, nunca
//       «Angel») y la franja (de noche sin los que no van de noche; sin nombre
//       de la referencia, sin los que lo piden); sin la entrada fija, «le
//       escribo otra vez», «esa persona», los ángulos de Claude ni «!»; las
//       reglas de Angel después de los ejemplos; la nota nunca entra; el número
//       libre; c02 («sé que…») nunca de ejemplo
//   H · la rotación: regenerar trae otros, dos referencias del mismo cliente
//       el mismo día con guías distintas, 40 referencias sin un recado en más de
//       la mitad de los prompts (con elegirRecado repetido, uno se pega: rojo)
//   I · la revisión del texto del modelo (las reglas de verificarRecado y las
//       de Angel como exigir/prohibir del bloque gestor): los 30 que se enseñan,
//       escritos con los datos de verdad, pasan en toda la matriz; un modelo
//       obediente pasa en 576 prompts; la copia de un ejemplo da aviso; la
//       salida, «no hace falta que me responda», «esa persona», «localizarla»,
//       los apellidos de la referencia, su nombre sin trato, «!», cifras,
//       «dónde», «Angel» con García, un nombre de los ejemplos, un cierre que
//       pide algo, las marcas de otro modo, sin presentación o sin despedida…
//       → crítico; el modo se reconoce por el texto
//   J · el handler: el modelo (1 llamada) o el recado del banco de respaldo
//       con su motivo (429, aborto, HTML 5xx, vacía, bloqueada, revisión que no
//       pasa, sin tiempo para la 2ª vuelta); solo_prompt; fuera del alcance
//       como en la v459; «Tomas» (tuteo para el guardarraíl) va al banco sin
//       gastar vueltas; los frenos con lo que escribió el MODELO (después de su
//       cierre nada, «no contestó» no insiste, su «quedó de avisarle» es el
//       tope, una huella de otra plantilla no engaña al freno)
// r2 (lo que encontraron los revisores, cada uno con su negativa):
//   A · lo de los lectores sin «sin preguntarle»; de noche «mañana»; la viñeta
//       del primer mensaje según lo que hay; «más breve» cuenta lo que va tal
//       cual; con Presión Alta, ningún ejemplo con salida, duda o «qué
//       posibilidad»; con García, ningún «Angel»; ninguna contracción rota
//   C · la despedida es la fórmula (lo de dentro o detrás se revisa); formas
//       naturales y acentos; los días sin monto; las cifras no hacen «Ya se lo
//       dijiste igual»; de noche ni «hoy» ni «al rato»; el sugerido no es su
//       atraso; el PAX con sus cifras; Alta sin la pregunta; la hora de la nota
//   D · el banco de respaldo reconoce el seguimiento del modelo; el aborto en
//       8,6 s desde la entrada; el motivo dice que falló la 2ª vuelta; la vuelta
//       del banco arrastrada tres generaciones
//   I · el recado que deja ver el crédito (por raíces), deja salida, dice que no
//       hace falta responder, pide otra cosa o apura → crítico; acentos; el
//       cierre a la referencia que comparte nombre con el cliente; las marcas
//       de modo naturales; el teléfono muerto dice que ya no entra
//   J · con el respaldo, «Generar otra vez» trae otros ejemplos
// r3 (lo que encontró la fase real 1, 60 mensajes con el modelo real):
//   K · sin «PAX» en el prompt ni al cliente (d19); lo que no sale en sus 60
//       («checar», «indíqueme», «dinero»…) y «platicamos» sin plática →
//       crítico; «Qué buscas» en telegráfico y la fórmula tras «;» fuera de lo
//       ya mandado (d13); la nota en líneas concretas después de los ejemplos
//       (d24, d25); Detallado más completo que Normal; la regla de la lista con
//       su propio nombre (d07); el calco de un ejemplo, crítico (d40 = p24),
//       y ninguno de sus 60 ni de sus 31 recados es calco de otro; el trato
//       tecleado (d34); el recado con el pronombre por el género de su trato
//       (r05, r12), lo concreto en el prompt y sus frases rotadas; sin el aviso
//       falso del cierre; la 2ª vuelta ve su intento; la memoria guarda lo que
//       se entrega (no el borrador); el respaldo dice qué lo tumbó; la entrada
//       rotada y los ejemplos repartidos en 40 clientes del día
//   El modelo simulado: copiaDe (un ejemplo reescrito: solo cae por el calco)
//   y obedienteDe (la entrada, una oración de cada ejemplo, lo que el caso
//   obliga: pasa todo).
// y pruebas negativas plantadas que TIENEN que salir rojo.
//
// Uso: node herramientas/ejemplos-angel.mjs [--sin-historia]   (sale con 1 si algo falla;
//      tarda unos 50 s, 30 de ellos esperando de verdad al reloj de Gemini simulado)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;
process.env.GEMINI_API_KEY = 'sin-red';
delete process.env.CONVAU_PROMPT_V3;
delete process.env.CONVAU_BANCO;

// ── Lo común: el reloj, el azar, el crudo ─────────────────────────────
// El reloj corre (base fija + lo que de verdad pasa): el modo final mide sus
// vueltas contra él.
const DateReal = Date;
async function conReloj(base, fn) {
  const t0 = DateReal.now();
  globalThis.Date = class extends DateReal { constructor(...a) { super(...(a.length ? a : [base + (DateReal.now() - t0)])); } static now() { return base + (DateReal.now() - t0); } };
  try { return await fn(); } finally { globalThis.Date = DateReal; }
}
function sembrarAzar(semilla) {
  let a = semilla >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function huella(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
const T0 = DateReal.parse('2026-10-05T06:00:00Z');   // lunes 5-oct, 0:00 en Monterrey
const aLas = (dia, hora) => T0 + (dia * 24 + hora) * 3600e3;
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1533', atraso: '', pagoSugerido: '', refTel: '', refNombre: '', refContexto: '' };
const clienteDe = (nombre, cuenta, tel) => ({ nombre, numCliente: cuenta, diaPago: 'Martes', cuotaSemanal: 450, numeroPagos: 52, pagosRealizados: 20,
                                              tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'regular', ...(tel ? { telefono: tel } : {}) });
function claveHist(cliente, clave) { const t = String(cliente.telefono || '').replace(/\D/g, '').slice(-10); return t.length === 10 ? 'tel:' + t : clave; }
function crudoDe({ cliente, clave, hoja = {}, gestor = 'Angel Ubaldo', ahora, store = {}, compromisos = {} }) {
  const h = { ...HOJA, ...hoja };
  const ref10 = String(h.refTel || '').replace(/\D/g, '').slice(-10);
  const claves = [`iaPrevMsg:${clave}:${h.etapa}`, `iaHistorial:${h.relacion === 'referencia' ? (ref10.length === 10 ? 'tel:' + ref10 : '') : claveHist(cliente, clave)}`,
                  `iaPalancas:${h.relacion === 'referencia' ? 'recado' : clave}`, `iaVar:${h.relacion === 'referencia' ? 'recado' : 'ficha'}`].filter(k => !k.endsWith(':'));
  return { v: 1, tipo: 'cobranza', cliente, clave, hoja: h, gestor: { nombre: gestor, telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey', ahora },
           memoria: Object.fromEntries(claves.map(k => [k, store[k] ?? null])), compromisos, build: 'ejemplos-angel' };
}
function guardar(store, js) { for (const [k, v] of Object.entries(js.memoriaEscrita || {})) { if (v == null) delete store[k]; else store[k] = String(v); } }
// «Se mandó»: el turno del gestor en el historial de ese teléfono (lo que la app guarda al abrir WhatsApp).
function mandar(store, cliente, clave, texto, fecha) {
  const k = 'iaHistorial:' + claveHist(cliente, clave);
  const t = store[k] ? JSON.parse(store[k]) : [];
  t.push({ quien: 'gestor', texto: String(texto).slice(0, 600), fecha });
  store[k] = JSON.stringify(t);
}

// El crudo de un recado a una referencia (fase 2: G, H, J; y A).
const REF0 = { relacion: 'referencia', refTel: '8341112233', refNombre: 'ANDREA ALVAREZ LUCAS', refContexto: '' };
const CLI_R = clienteDe('KARLA ALVAREZ RUIZ', '01-01-09300-1774740', '8345550199');
const crudoRecado = ({ hoja = {}, ahora = aLas(1, 15), cliente = CLI_R, gestor = 'Angel Ubaldo', store = {}, clave = '-KR' } = {}) =>
  crudoDe({ cliente, clave, hoja: { ...REF0, ...hoja }, gestor, ahora, store });

// ── El modelo simulado ────────────────────────────────────────────────
// modo: 'obediente' (reescribe el primer ejemplo para este cliente: pasa la
// revisión), 'mal' (siempre con los datos del ejemplo: no pasa), '429',
// 'aborto' (8,6 s), 'html' (502 con una página), 'vacia', 'bloqueada',
// 'lento-mal' (5 s y no pasa), 'fijo' (un texto que depende del prompt, para E),
// 'mal-429' (la primera no pasa y la segunda vuelta da 429).
// r3: 'ahorita' (la primera con «Ahorita…», crítico; la segunda, obediente) y
// CAPTURA, los prompts de sistema de cada llamada (la segunda vuelta ve su intento).
let MODO = 'obediente', llamadas = 0, vueltaPedido = 0;
const CAPTURA = [];
const respuesta = (texto, extra = {}) => ({ candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: 'simulado', ...extra });
const okRes = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) });
function modeloSimulado(obediente) {
  globalThis.fetch = (url, init) => {
    llamadas++;
    vueltaPedido++;
    const body = JSON.parse(init.body);
    const sys = ((body.systemInstruction && body.systemInstruction.parts) || []).map(p => p.text).join('\n');
    CAPTURA.push(sys);
    if (MODO === 'ahorita' && vueltaPedido === 1) return Promise.resolve(okRes(respuesta(obediente(sys).replace(/ (¡?Que tenga [^.!]+[.!])$/, ' Ahorita me aparece pendiente. $1'))));
    // r4: 'inmediato' (la primera con «de inmediato», crítico; la segunda, obediente),
    // 'porloque' (el recado con «, por lo que»), 'calco' (la primera calca el
    // Ejemplo 1; la segunda, obediente) y 'calco-siempre' (las tres calcan).
    if (MODO === 'inmediato' && vueltaPedido === 1) return Promise.resolve(okRes(respuesta(obediente(sys).replace(/ (¡?Que tenga [^.!]+[.!])$/, ' Si ya pagó, lo reviso de inmediato. $1'))));
    // v464 · 'tramite': la primera con «trámite» (sin cambio seguro: el código no
    // lo arregla y va a la 2ª vuelta, como «ahorita» y «de inmediato» antes).
    if (MODO === 'tramite' && vueltaPedido === 1) return Promise.resolve(okRes(respuesta(obediente(sys).replace(/ (¡?Que tenga [^.!]+[.!])$/, ' El trámite me aparece pendiente. $1'))));
    if (MODO === 'porloque' && vueltaPedido === 1) return Promise.resolve(okRes(respuesta(obediente(sys).replace(/ y hasta hoy no he podido comunicarme\./, ', por lo que le escribo, ya que hasta hoy no he podido comunicarme.'))));
    if ((MODO === 'calco' && vueltaPedido === 1) || MODO === 'calco-siempre') return Promise.resolve(okRes(respuesta(esPromptRecado(sys) ? copiaRecado(sys) : copiaDe(sys))));
    if (MODO === '429' || (MODO === 'mal-429' && vueltaPedido > 1)) { const j = { error: { code: 429, message: 'Resource has been exhausted (e.g. check quota).', status: 'RESOURCE_EXHAUSTED' } }; return Promise.resolve({ ok: false, status: 429, json: async () => j, text: async () => JSON.stringify(j) }); }
    if (MODO === 'html') { const h = '<html><head><title>502 Bad Gateway</title></head><body><h1>502 Bad Gateway</h1></body></html>'; return Promise.resolve({ ok: false, status: 502, json: async () => JSON.parse(h), text: async () => h }); }
    if (MODO === 'vacia') return Promise.resolve(okRes({ candidates: [{ content: { parts: [] }, finishReason: 'STOP' }] }));
    if (MODO === 'bloqueada') return Promise.resolve(okRes({ promptFeedback: { blockReason: 'SAFETY' } }));
    if (MODO === 'aborto') {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => resolve(okRes(respuesta(obediente(sys)))), 8600);
        init.signal.addEventListener('abort', () => { clearTimeout(t); const e = new Error('The operation was aborted'); e.name = 'AbortError'; reject(e); });
      });
    }
    if (MODO === 'fijo') return Promise.resolve(okRes(respuesta(`Hola, buenas tardes. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo por su cuenta (${huella(sys)}). Quedo pendiente, muchas gracias.`)));
    const malo = 'Buenas tardes, señor Juan Humberto. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta *#01-01-08624-0071816* me aparece con *$1,375 de atraso*, quedo pendiente de su respuesta.';
    if (MODO === 'mal' || MODO === 'mal-429') return Promise.resolve(okRes(respuesta(malo)));
    if (MODO === 'lento-mal') return new Promise(r => setTimeout(() => r(okRes(respuesta(malo))), 5000));
    return Promise.resolve(okRes(respuesta(obediente(sys))));
  };
}

// ── E · la matriz que se corre en un proceso aparte ──────────────────
function casosDeLaMatriz() {
  const C = [clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099'), clienteDe('MARIA GUADALUPE TORRES LUNA', '0101093052910099', '8345550100')];
  const hojas = [{}, { tono: 'suave', extension: 'detallado' }, { etapa: 'seguimiento' }, { tono: 'alta' }, { extension: 'corto' }, { contexto: 'Mañana paso en la tarde' },
    { oferta: 'Liquida con $3,500 hasta el 10 de octubre' }, { cifra: 'sugerido', pagoSugerido: '600' }, { solucion: 'plan' }, { lineas: '4' }, { telContacto: '8341234567' },
    { montoManual: '' }, { monto: false }, { relacion: 'referencia', refTel: '8341112233', refNombre: 'Rosa', refContexto: 'es su hermana' }, { etapa: 'dialogo' },
    { etapa: 'notificacion' }, { contexto: 'Dice que ya pagó ayer' },
    // (v460, fase 2) más recados: sin nombre y corto, quedó de avisarle, cierre.
    { relacion: 'referencia', refTel: '8341112234', refNombre: 'Referencia sin nombre', extension: 'corto' },
    { relacion: 'referencia', refTel: '8341112235', refNombre: 'ANDREA ALVAREZ LUCAS', refContexto: 'quedo de avisarle' },
    { relacion: 'referencia', refTel: '8341112236', refNombre: 'Pedro Gomez', refContexto: 'dice que no lo conoce' }];
  const casos = [];
  let n = 0;
  for (const c of C) for (const h of [10, 20]) for (const hoja of hojas) casos.push({ id: 'e' + (n++), cliente: c, clave: '-K' + n, hoja, ahora: aLas(1, h), extra: { final: true } });
  // Con memoria: la vuelta del banco, la palanca de los ejemplos y un mensaje de hoy.
  const mem = { 'iaPalancas:-Kmem': JSON.stringify([['gestor:recorrido', 'gestor-cierre:c2'], ['banco:p03', 'banco-ya:p03', 'angel-ej:p07.p12.p21.@hrwj0']]),
                'iaHistorial:tel:8345550099': JSON.stringify([{ quien: 'gestor', texto: 'Buenas tardes, señor Israel. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta *#01-01-08624-0081426* tiene atraso.', fecha: aLas(1, 9) }]) };
  for (const hoja of [{}, { etapa: 'dialogo' }, { tono: 'alta' }]) casos.push({ id: 'e' + (n++), cliente: C[0], clave: '-Kmem', hoja, ahora: aLas(1, 11), mem, extra: { final: true } });
  // (v460, fase 2) Un recado con lo que ya escribió el modelo a ese teléfono (un
  // cierre sin huella) y la bolsa del recado: apagado lo lee como la v459.
  const memR = { 'iaPalancas:recado': JSON.stringify([['recado:f04', 'recado-ya:r1s8cm12:c68chi4:n1s3s2ut:f04:hrvfu:f06,f02,f03:']]),
                 'iaHistorial:tel:8341112237': JSON.stringify([{ quien: 'gestor', texto: 'Buenas tardes, señorita Andrea. Muchas gracias por responderme, y disculpe la molestia que le causé con mi mensaje. Ya no le voy a escribir por este motivo. Que tenga una excelente tarde.', fecha: aLas(0, 15) }]) };
  for (const hoja of [{ relacion: 'referencia', refTel: '8341112237', refNombre: 'ANDREA ALVAREZ LUCAS' }, { relacion: 'referencia', refTel: '8341112238', refNombre: 'ANDREA ALVAREZ LUCAS' }])
    casos.push({ id: 'e' + (n++), cliente: C[0], clave: '-KmemR', hoja, ahora: aLas(1, 11), mem: memR, extra: { final: true } });
  for (const extra of [{ solo_prompt: true }, { solo_prompt: true, final: true }, {}]) for (const hoja of [{}, { extension: 'corto' }, { etapa: 'dialogo' }])
    casos.push({ id: 'e' + (n++), cliente: C[1], clave: '-Kx', hoja, ahora: aLas(2, 16), extra });
  casos.push({ id: 'e' + (n++), cliente: C[0], clave: '-Kac', hoja: {}, ahora: aLas(3, 11), extra: { final: true },
               compromisos: { a1: { clienteKey: '-Kac', fecha: '2026-10-06', tipo: 'pago', monto: 500, estado: 'incumplido' } } });
  return casos;
}
async function correrMatriz(raiz) {
  MODO = 'fijo';
  modeloSimulado(() => '');
  const { handler } = await import(de(raiz, 'netlify/functions/armar-prompt.mjs'));
  for (const k of casosDeLaMatriz()) {
    const crudo = crudoDe({ cliente: k.cliente, clave: k.clave, hoja: k.hoja, ahora: k.ahora, store: { ...(k.mem || {}) }, compromisos: k.compromisos || {} });
    sembrarAzar(Number.parseInt(huella(k.id), 36));
    // El reloj fijo (como banco-angel): los tiempos del modo final salen en 0 y el texto es el mismo.
    const R = Date;
    globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [k.ahora])); } static now() { return k.ahora; } };
    let r;
    try { r = await handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, ...k.extra }) }); } finally { globalThis.Date = R; }
    process.stdout.write(JSON.stringify({ id: k.id, cobro: !k.hoja.relacion && !['dialogo', 'notificacion'].includes(k.hoja.etapa) && !k.hoja.lineas && !/pag[oó]/.test(k.hoja.contexto || ''),
                                          recado: k.hoja.relacion === 'referencia', status: r.statusCode, body: r.body }) + '\n');
  }
}
if (process.argv[2] === '--matriz') {
  await correrMatriz(process.argv[3] || RAIZ);
  // Antes de salir, que llegue todo lo escrito: con la salida a una tubería (spawnSync, el CI), process.exit() corta lo que quedó en cola (v476: banco-angel daba 18 de 175 casos con la máquina cargada).
  await new Promise(r => process.stdout.write('', r));
  process.exit(0);
}

// ═════════════════════════════════════════════════════════════════
// LAS PRUEBAS
// ═════════════════════════════════════════════════════════════════
const sinHistoria = process.argv.includes('--sin-historia');
const B = await import(de(RAIZ, 'netlify/lib/banco-angel.mjs'));
const P = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
const E = await import(de(RAIZ, 'netlify/lib/ejemplos-angel.mjs'));
const G = await import(de(RAIZ, 'www/ia-guardrail.js'));
const AP = await import(de(RAIZ, 'netlify/functions/armar-prompt.mjs'));
const RB = await import(de(RAIZ, 'netlify/lib/recados-banco.mjs'));
const IE = await import(de(RAIZ, 'www/ia-entrada.js'));
const { handler } = AP;
// v461 · Con el tono del chip (TONO_POR_PRESION en prompt-gestor.mjs), Media
// y Alta enseñan solo los ejemplos que van con su tono (Media 12 de los 30
// primeros mensajes, Alta 8) y la revisión mide el tono. La mecánica de los
// ejemplos (rotación, reparto, calco, su vocabulario, el respaldo) se prueba
// aquí con Suave, que es el tono de sus ejemplos y enseña los 30; la matriz de
// chips, con todos. El tono de cada chip lo prueba herramientas/tono-presion.mjs.
// (Solo en este proceso: la matriz del interruptor, E, corre como siempre.)
const TONO_BASE = P.TONO_POR_PRESION ? 'suave' : 'media';
HOJA.tono = TONO_BASE;

let problemas = 0, comprobaciones = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));
const negativa = (salioRojo, m, detalle) => ok(salioRojo, 'negativa: ' + m, detalle);

if (!E.IA_CON_EJEMPLOS) {
  console.log('· IA_CON_EJEMPLOS está apagado en este proceso (CONVAU_EJEMPLOS=apagado o el interruptor en false): se prueban la revisión (C, I), el interruptor (E) y las cifras (F); el prompt, la rotación y el respaldo (A, B, D, G, H, J) se omiten.');
}

// Dos modelos simulados (r3):
//   copiaDe      reescribe UN ejemplo del prompt para ESTE cliente (su trato y
//                nombre, su cuenta, su monto) y agrega lo que el caso obliga tal
//                cual: un calco, que desde la r3 es crítico; sirve para probar
//                que las DEMÁS reglas no castigan su manera (soloCalco).
//   obedienteDe  el obediente: la entrada tal cual, una oración de cada ejemplo
//                (del primero, la de la cuenta y el monto), lo que el caso
//                obliga y la despedida: uno nuevo con su manera, que no calca
//                ninguno.
const CLI_EJ = Object.values(B.CLIENTES_DE_EJEMPLO);
function datosDelPrompt(sys) {
  const sec = t => { const i = sys.indexOf('## ' + t); if (i < 0) return ''; const j = sys.indexOf('\n## ', i + 3); return sys.slice(i, j < 0 ? undefined : j); };
  const cli = sec('El cliente');
  return {
    tn: (cli.match(/Se llama (.+?)(?:: así|\. En el seguimiento)/) || [])[1] || '',
    cuenta: (cli.match(/Su cuenta, con # y en negritas: \*([^*]+)\*/) || [])[1] || '',
    monto: (cli.match(/Su atraso, en negritas: \*(\$[\d,]+)\*/) || [])[1] || '',
    entrada: (cli.match(/Empieza así, tal cual \([^)]*\): «(.+)»$/m) || [])[1] || '',
    ejemplos: [...sys.matchAll(/^Ejemplo \d+:\n(.+)$/gm)].map(m => m[1]),
    literales: [...sec('Además, en este mensaje').matchAll(/tal cual: «([^»]+)»/g)].map(m => m[1]),
    porEjemplo: [...sec('Además, en este mensaje').matchAll(/Por ejemplo: «([^«»]+)»/g)].map(m => m[1]),
    pasas: (sec('Además, en este mensaje').match(/Tu paso es ([^:]+): dilo|Di que pasas ([^(]+) \(/) || []).slice(1).find(Boolean) || '',
    seg: /Son \w+ seguimientos/.test(sys),
    // v461 · Con Presión Alta, la firmeza que pide «El tono de este mensaje».
    firme: (sec('El tono de este mensaje').match(/Que se note que tiene que quedar: «([^»]+)»/) || [])[1] || '',
  };
}
// Un texto de Angel (con los datos de SU cliente) para ESTE cliente.
function paraEsteCliente(t, d) {
  let x = t;
  for (const ej of CLI_EJ) {
    if (ej.nombre) {
      const conTrato = new RegExp(`${ej.trato} ${ej.nombre}`, 'g');
      x = d.tn ? x.replace(conTrato, d.tn).split(ej.nombre).join(d.tn.replace(/^señor(?:a|ita)? /, '')) : x.replace(new RegExp(`,? ${ej.trato} ${ej.nombre}|,? ${ej.nombre}`, 'g'), '');
    }
    x = d.cuenta ? x.split(ej.cuenta).join(d.cuenta) : x.replace(new RegExp(`(?:su |la )?cuenta \\*${ej.cuenta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\*,?`, 'g'), 'su cuenta');
    const m = B.dineroBanco(ej.monto);
    x = d.monto ? x.split(m).join(d.monto) : x.replace(new RegExp(`,? ?(?:(?:me aparece|aparece|tiene) )?(?:con |por |de )?(?:un (?:atraso|pendiente) de )?\\*\\$${m.slice(1)}[^*]*\\*`, 'g'), ' con atraso');
  }
  return x.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1');
}
// Lo que el caso obliga y el modelo agrega tal cual (o con sus palabras: la oferta).
function extrasDe(sys, d) {
  // (La oferta: con sus palabras y las cifras tal cual; la revisión exige las
  // cifras y pegar la nota del PAX es otro crítico, vPegado.)
  const pax = (sys.match(/<CONTENIDO_NO_CONFIABLE origen="lo autorizado para su cuenta">\n([\s\S]*?)\n<\/CONTENIDO_NO_CONFIABLE>/) || [])[1];
  const cifrasPax = pax ? (pax.match(/\$\s?\d[\d,.]*\d/g) || []) : [];
  return [...(cifrasPax.length ? [`Para su cuenta le tengo autorizado un pago de ${cifrasPax.join(' y ')}, si le interesa aprovecharlo.`] : []),
          ...d.literales, ...d.porEjemplo.map(e => (/[.!?]$/.test(e) ? e : e + '.')), ...(d.pasas ? [`Paso ${d.pasas.trim()} a su domicilio.`] : []),
          ...(d.firme ? [d.firme + '.'] : []),
          // v464 · Su día de pago, si el caso lo pide (DIA_DE_PAGO_ANGEL).
          ...(/\n- Hoy es su día de pago \(/.test(sys) ? ['Hoy es su día de pago.'] : []),
          ...((sys.match(/\n- Su día de pago fue el (\S+): dilo/) || []).slice(1).map(x => `Su día de pago fue el ${x}.`))];
}
// Con Presión Alta, lo que el prompt le dice que no haga y su ejemplo trae.
const MAL_ALTA = /qu[eé]\s+posibilidad|tambi[eé]n\s+est[aá]\s+bien|no\s+hay\s+problema|cualquiera\s+de\s+esas|quiz[aá]/i;
function copiaDe(sys, { cual = 0 } = {}) {
  const d = datosDelPrompt(sys);
  if (!d.ejemplos.length) return 'Hola, buenas tardes. Le escribo por su cuenta. Que tenga una excelente tarde.';
  let t = paraEsteCliente(d.ejemplos[cual % d.ejemplos.length], d);
  if (/- Presión alta:/.test(sys)) {
    const o = t.split(/(?<=[.!?])\s+/);
    t = o.filter((x, i) => i === 0 || i === o.length - 1 || !MAL_ALTA.test(x)).join(' ');
  }
  const extra = extrasDe(sys, d);
  if (extra.length) t = t.replace(/ Que tenga ([^.]+\.)$/, ' ' + extra.join(' ') + ' Que tenga $1');
  return t;
}
const CORT_INI = /^(?:hola\b|buen[oa]s?\s|buen\s+d[ií]a|¿\s*c[oó]mo\s+est[aá]|¿\s*qu[eé]\s+tal|¿\s*c[oó]mo\s+va)/i;
const oracionesDe = t => String(t).split(/(?<=[.!?])\s+/).filter(Boolean);
const cuerpoDeEjemplo = t => { const o = oracionesDe(t); let i = 0; while (i < o.length && CORT_INI.test(o[i]) && o[i].length < 70) i++; return o.slice(i).filter(x => !/Banco Azteca/.test(x) && !/^¡?Que tenga/.test(x) && !/^¿/.test(x)); };
function obedienteDe(sys, { cual = 0 } = {}) {
  const d = datosDelPrompt(sys);
  if (!d.ejemplos.length) return 'Hola, buenas tardes. Le escribo por su cuenta. Que tenga una excelente tarde.';
  const alta = /- Presión alta:/.test(sys);
  const n = d.ejemplos.length, k0 = cual % n;
  const cuerpos = d.ejemplos.map(t => cuerpoDeEjemplo(t).filter(x => !(alta && MAL_ALTA.test(x))));
  const c0 = cuerpos[k0];
  const elegidas = [];
  const conCuenta = c0.find(x => /\*#/.test(x)), conMonto = c0.find(x => /\*\$/.test(x));
  if (conCuenta) elegidas.push(conCuenta);
  if (conMonto && conMonto !== conCuenta) elegidas.push(conMonto);
  if (!elegidas.length && c0.length) elegidas.push(c0[cual % c0.length]);
  // De los demás, la más corta de cada uno (de 6 palabras o más): así ninguno pesa de más.
  for (let j = 1; j < n; j++) {
    const c = cuerpos[(k0 + j) % n].filter(x => !/\*/.test(x) && !elegidas.includes(x) && x.split(/\s+/).length >= 6).sort((a, b) => a.length - b.length);
    if (c.length) elegidas.push(c[0]);
  }
  const entrada = d.entrada || oracionesDe(paraEsteCliente(d.ejemplos[k0], d)).filter(x => CORT_INI.test(x) || /Banco Azteca/.test(x)).join(' ');
  const desp = oracionesDe(d.ejemplos[k0]).pop();
  let t = [entrada, paraEsteCliente(elegidas.join(' '), d), ...extrasDe(sys, d)].join(' ');
  if (/Más completo que ellos(?:: de 7| \(el largo, abajo\))/.test(sys)) t += ' Le escribo antes de pasar para no llegar sin avisarle. Si ya pagó, puede que todavía no me aparezca reflejado.';
  // (Como un modelo que escribe con sus palabras: si aun así se parece a uno, una oración suya más.)
  const prot0 = new Set(extrasDe(sys, d).flatMap(x => oracionesDe(String(x || ''))).map(x => x.trim()));
  const contraCalco = ['Le aviso con tiempo para organizarme.', 'Así sé cómo organizarme el resto del día.', 'Con lo que me diga, me organizo.', 'Quiero saber cómo va con su cuenta.', 'Le escribo con calma para saber qué le queda mejor.'];
  for (const x of contraCalco)
    if (G.calcoAngelIA(t + ' ' + desp, d.ejemplos, { literales: d.literales }).parte >= G.CALCO_TOPE_IA) t += ' ' + x;
  const calca = x => G.calcoAngelIA(x, d.ejemplos, { literales: d.literales }).parte >= G.CALCO_TOPE_IA;
  let r = largoDelPrompt(sys, t, desp, { protegidas: [entrada, ...extrasDe(sys, d), ...contraCalco], calca });
  // v461 r3 · Recortada al largo, si lo que queda es casi la oración del ejemplo con
  // la cuenta y el monto, esa con sus palabras (los mismos datos).
  if (calca(r) && /- Largo: de \d+ a \d+ palabras/.test(sys) && (d.cuenta || d.monto)) {
    // La reescritura conserva pedir el pago incluso si la cifra va en su oración de sugerido.
    const datoNeutro = d.cuenta ? `Para dar seguimiento a *${d.cuenta}*${d.monto ? `, el pago que solicito es de *${d.monto}*` : ', le solicito realizar su pago'}.` : `El pago que solicito para atender su cuenta es de *${d.monto}*.`;
    const sinEj = oracionesDe(r).filter(x => !/\*[#$]/.test(x) || prot0.has(x.trim()));
    sinEj.splice(Math.min(sinEj.length - 1, oracionesDe(entrada).length), 0, datoNeutro);
    r = largoDelPrompt(sys, sinEj.slice(0, -1).join(' '), desp, { protegidas: [entrada, datoNeutro, ...extrasDe(sys, d), ...contraCalco], calca });
  }
  return r;
}
// v461 r3 · El largo que pide el prompt («Largo: de X a Y palabras», con el tono
// del chip), como lo cumpliría un modelo obediente: de más, fuera oraciones del
// medio (nunca la entrada, la cuenta, el monto ni lo que va tal cual); de menos,
// oraciones neutras suyas. Sin el rango (apagado), como siempre.
const RELLENO_LARGO = ['Con lo que me diga dejo todo en orden.', 'Por aquí mismo me puede contestar cuando lo vea.',
  'Así sé cómo organizar el resto del día.', 'Con su respuesta dejo anotado lo que corresponde.', 'En cuanto me conteste lo reviso con calma.',
  'Le escribo para tenerlo presente.', 'Con eso tengo todo claro.', 'Se lo agradezco de antemano.'];
function largoDelPrompt(sys, t, desp, { protegidas = [], calca = null } = {}) {
  const limpiar = x => x.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1');
  const lg = (String(sys).match(/Largo: de (\d+) a (\d+) palabras/) || []).slice(1).map(Number);
  if (lg.length !== 2) return limpiar(t + ' ' + desp);
  const pal = x => String(x).split(/\s+/).filter(Boolean).length;
  const prot = new Set(protegidas.flatMap(x => oracionesDe(String(x || ''))).map(x => x.trim()));
  let o = oracionesDe(limpiar(t));
  const libres = () => o.map((x, i) => i).filter(i => !prot.has(o[i].trim()) && !/\*/.test(o[i]));
  // De más: fuera las más largas de las que vienen de los ejemplos (las que más calcan).
  while (pal(o.join(' ') + ' ' + desp) > lg[1] && libres().length) { const i = libres().sort((a, b) => o[b].length - o[a].length)[0]; o.splice(i, 1); }
  let k = 0;
  const rellenar = () => { while (k < RELLENO_LARGO.length && pal(o.join(' ') + ' ' + desp) < lg[0]) o.push(RELLENO_LARGO[k++]); };
  rellenar();
  // Si lo que quedó calca un ejemplo, una de sus oraciones por una neutra (como un modelo que reescribe).
  for (let n = 0; calca && n < 4 && calca(limpiar(o.join(' ') + ' ' + desp)) && libres().length; n++) {
    const i = libres().filter(j => !RELLENO_LARGO.includes(o[j])).sort((a, b) => o[b].length - o[a].length)[0];
    if (i === undefined) break;
    o.splice(i, 1); rellenar();
  }
  return limpiar(o.join(' ') + ' ' + desp);
}
// El único crítico es el calco (lo que copiaDe tiene que dar).
// (v461 r3: un ejemplo copiado entero puede pasar del largo que pide el chip; eso también es suyo, no de su manera.)
const soloCalco = gr => gr.criticos.length > 0 && gr.criticos.every(r => r.id === 'gestor' && String(r.detalle).replace(/\.$/, '').split(' | ').every(x => /^Es casi el Ejemplo \d/.test(x) || /^Eso no va: Largo: pasa de|^Falta el largo:/.test(x)))
  && gr.criticos.some(r => /Es casi el Ejemplo \d/.test(r.detalle));
// v460 (fase 2) · El recado. copiaRecado reescribe un ejemplo del prompt con
// los nombres de ESTA referencia y de a quien busca (los de ejemplo salen de
// los grupos de recados-banco.mjs), sin cambiar nada más: un calco (r3). El
// obediente (r3) escribe con lo que el prompt da tal cual: la entrada, su
// presentación, lo de su modo (la referencia, el número que ya no entra, la
// frase del «quedó» o del cierre), la petición con su verbo y la despedida.
const CLIS_EJ_R = Object.values(RB.CLIS_DE_EJEMPLO).flat().sort((a, b) => b.length - a.length);
const REFS_EJ_R = Object.values(RB.REFS_DE_EJEMPLO).flat().sort((a, b) => b.length - a.length);
const sinArticulo = x => String(x || '').replace(/^(?:el|la)\s+/, '');
function datosRecado(sys) {
  const s = String(sys);
  return {
    tnRef: (s.match(/A esta persona la saludas «([^»]+)»/) || [])[1] || '',
    cli: (s.match(/A quien buscas lo nombras así, tal cual: «([^»]+)»/) || [])[1] || '',
    ejemplos: [...s.matchAll(/^Ejemplo \d+:\n(.+)$/gm)].map(m => m[1]),
    entrada: (s.match(/Empieza así, tal cual \([^)]*\): «(.+)»$/m) || [])[1] || '',
    yo: (s.match(/^- Tú: (.+?), de Banco Azteca/m) || [])[1] || '',
    verbo: (s.match(/que te (busque|escriba|marque) por este mismo número/) || [])[1] || 'busque',
    quedo: (s.match(/dilo así: «([^»]+)»/) || [])[1] || '',
    cierre: (s.match(/le dices, así: «([^»]+)»/) || [])[1] || '',
    desp: (s.match(/La despedida va al final, en su propia oración y con punto: «([^»]+)»/) || [])[1] || 'Que tenga una excelente tarde.',
    muerto: /el número que tienes ya no entra;/.test(s),
  };
}
function paraEstaReferencia(t, d) {
  let x = t;
  for (const c of CLIS_EJ_R) if (x.includes(sinArticulo(c))) x = x.split(sinArticulo(c)).join(sinArticulo(d.cli));
  for (const r of REFS_EJ_R) if (new RegExp(`(?<![\\p{L}])${r}(?![\\p{L}])`, 'u').test(x)) x = x.replace(new RegExp(`(?<![\\p{L}])${r}(?![\\p{L}])`, 'gu'), d.tnRef);
  return x;
}
function copiaRecado(sys, { cual = 0 } = {}) {
  const d = datosRecado(sys);
  return d.ejemplos.length ? paraEstaReferencia(d.ejemplos[cual % d.ejemplos.length], d) : 'Hola, buenas tardes.';
}
function obedienteRecado(sys) {
  const d0 = datosRecado(sys);
  const d = d0;
  const deCli = String(d0.cli).replace(/^el\s+/, 'del ').replace(/^(?!del )/, 'de ');
  const yo = d.yo ? `Soy ${d.yo}, de Banco Azteca.` : '';
  if (d.cierre) return `${d.entrada} Muchas gracias por contestarme. Por lo que me comenta, entiendo que por este número no voy a encontrar a quien busco. Disculpe la molestia. ${d.cierre}. ${d.desp}`;
  if (d.quedo) return `${d.entrada} ${yo} ${d.quedo}. Si llegan a hablar, nada más dígale que me ${d.verbo} por este mismo número. ${d.desp}`;
  if (d.muerto) return `${d.entrada} ${yo} Desde hace unos días el teléfono que tengo ya no funciona, y su número me aparece como referencia ${deCli}. Cuando tenga oportunidad, ¿le podría avisar que me ${d.verbo} por este mismo número? ${d.desp}`;
  return `${d.entrada} ${yo} Su número me aparece como referencia ${deCli} y hasta hoy no he podido comunicarme. ¿Me haría el favor de avisarle que me ${d.verbo} por este mismo número? ${d.desp}`;
}
const esPromptRecado = sys => /## Así se les escribe a otras referencias/.test(sys);
modeloSimulado(sys => (esPromptRecado(sys) ? obedienteRecado(sys) : obedienteDe(sys)));

// Llama al handler con el crudo, el reloj y el modo del modelo.
async function pedir(crudo, extra = { final: true }, modo = 'obediente') {
  MODO = modo;
  vueltaPedido = 0;
  const l0 = llamadas;
  const t = DateReal.now();
  const r = await conReloj(crudo.gestor.ahora, () => handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, ...extra }) }));
  return { status: r.statusCode, js: JSON.parse(r.body), body: r.body, ms: DateReal.now() - t, llamadas: llamadas - l0 };
}
// Los prompts de un caso (por la entrada del handler: armarGestorConEjemplos).
async function promptDe(crudo) { return (await pedir(crudo, { solo_prompt: true })).js; }
const ejemplosDe = sys => [...String(sys).matchAll(/^Ejemplo \d+:\n(.+)$/gm)].map(m => m[1]);

// ── A · EL PROMPT ──────────────────────────────────────────────────────
if (E.IA_CON_EJEMPLOS) {
  console.log('\nA · el prompt: cuántos ejemplos, de qué tipo, armados con su cliente, sin conflictos, y lo que el caso obliga después');
  const CLI = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099');
  const CLI_F = clienteDe('MARIA GUADALUPE TORRES LUNA', '0101093052910099', '8345550100');
  const CLI_SIN = clienteDe('GARCIA', '01-09-08806-0013999', '8345550101');
  // El revisor de la sección: cuántos, distintos, del tipo, armados con su cliente.
  function revisarEjemplos(js, { n, tipo, cliente, franja = 'tarde' }) {
    const g = js.gestor || {};
    const ej = ejemplosDe(js.systemPrompt);
    const fallas = [];
    if (g.v !== 3 || g.forma !== 'angel') fallas.push('no es la forma angel (v ' + g.v + ')');
    if (ej.length !== n) fallas.push(`${ej.length} ejemplos (se piden ${n})`);
    if (!Array.isArray(g.ejemplos) || g.ejemplos.length !== n || new Set(g.ejemplos).size !== n) fallas.push('ids: ' + JSON.stringify(g.ejemplos));
    if ((g.ejemplos || []).some(id => (id[0] === 'p') !== (tipo === 'primer'))) fallas.push('de otro tipo: ' + g.ejemplos.join(' '));
    if (new Set(ej).size !== ej.length) fallas.push('dos ejemplos iguales');
    const cuentaEste = B.cuentaComoAngel(cliente.numCliente);
    if (ej.some(t => t.includes(cuentaEste))) fallas.push('un ejemplo trae la cuenta de ESTE cliente');
    if (ej.some(t => /Israel|Maria Guadalupe/.test(t))) fallas.push('un ejemplo trae el nombre de ESTE cliente');
    if (tipo === 'primer' && ej.some(t => !CLI_EJ.some(c => t.includes(c.cuenta)))) fallas.push('un primer mensaje sin la cuenta de su cliente de ejemplo');
    const sal = { manana: /^(?:Hola, )?(?:¿[^?]+\? )?(?:Hola, [^.]+\. )?Buenos días|buenos días/i, tarde: /buenas tardes/i, noche: /buenas noches/i }[franja];
    if (ej.some(t => !sal.test(t))) fallas.push('un ejemplo sin el saludo de ' + franja);
    if (franja === 'noche' && ej.some(t => /Que tenga[^.]*\b(?:tarde|día)\b/.test(t))) fallas.push('de noche con despedida de día o tarde');
    if (ej.some(t => /[{}]/.test(t))) fallas.push('hueco suelto');
    if (ej.some(t => G.FRASES_AJENAS_AL_GESTOR.some(f => f.rx.test(t)))) fallas.push('un ejemplo con una frase que ningún gestor usa');
    if (ej.some(t => G.NO_DECIR_ANGEL_IA.some(f => f.rx.test(t)))) fallas.push('un ejemplo con algo que la revisión de la forma nueva caza');
    return fallas;
  }
  const casosA = [
    ['Normal, tarde', CLI, {}, 3, 'tarde'], ['Detallado', CLI, { extension: 'detallado' }, 4, 'tarde'], ['Corto', CLI, { extension: 'corto' }, 3, 'tarde'],
    ['al que le molesta', CLI, { contexto: 'le molesta que le escriban' }, 3, 'tarde'], ['Suave', CLI_F, { tono: 'suave' }, 3, 'tarde'],
    ['Alta', CLI, { tono: 'alta' }, 3, 'tarde'], ['mañana', CLI, {}, 3, 'manana', 9], ['noche', CLI, {}, 3, 'noche', 20],
    ['sin nombre seguro', CLI_SIN, {}, 3, 'tarde'], ['No sé si ya pagó', CLI_F, { etapa: 'seguimiento' }, 3, 'tarde'],
    ['número de cuenta sin guiones', CLI_F, {}, 3, 'tarde'],
  ];
  const fallasA = [];
  for (const [nom, cli, hoja, n, franja, hora] of casosA) {
    const js = await promptDe(crudoDe({ cliente: cli, clave: '-KA', hoja, ahora: aLas(1, hora || 15) }));
    const f = revisarEjemplos(js, { n, tipo: 'primer', cliente: cli, franja });
    if (f.length) fallasA.push(nom + ': ' + f.join(', '));
    // (v461 r3: con el tono del chip, el largo va en palabras: «Más breve que ellos (el largo, abajo)».)
    if (/molesta|Corto/.test(nom) && !/Más breve que ellos(?:: de 3 a 4 oraciones| \(el largo, abajo\))/.test(js.systemPrompt)) fallasA.push(nom + ': sin «más breve»');
    if (!/molesta|Corto/.test(nom) && /Más breve que ellos/.test(js.systemPrompt)) fallasA.push(nom + ': «más breve» sin pedirlo');
  }
  ok(!fallasA.length, `${casosA.length} casos: 3 ejemplos en Normal, Corto (con «más breve»), Suave, Alta y al que le molesta, 4 en Detallado; distintos, del tipo, armados con su cliente de ejemplo, con el saludo de la franja (de noche «Buenas noches» y su despedida), sin frases que la revisión caza`, fallasA.slice(0, 3).join(' | '));
  {
    // Negativas del revisor: dos ejemplos en lugar de tres, y uno con los datos de este cliente.
    const js = await promptDe(crudoDe({ cliente: CLI, clave: '-KA', hoja: {}, ahora: aLas(1, 15) }));
    const ej = ejemplosDe(js.systemPrompt);
    const quitado = { ...js, systemPrompt: js.systemPrompt.replace(/\n\nEjemplo 3:\n.+/, ''), gestor: { ...js.gestor, ejemplos: js.gestor.ejemplos.slice(0, 2) } };
    const conEste = { ...js, systemPrompt: js.systemPrompt.replace(ej[0], B.renderPlantilla(B.PLANTILLAS.find(p => p.id === js.gestor.ejemplos[0]), { trato: 'señor', nombre: 'Israel', cuenta: '#01-01-08624-0081426', monto: 1533, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' })) };
    negativa(revisarEjemplos(quitado, { n: 3, tipo: 'primer', cliente: CLI }).length > 0 && revisarEjemplos(conEste, { n: 3, tipo: 'primer', cliente: CLI }).length > 0,
      'el revisor caza dos ejemplos en lugar de tres y un ejemplo armado con los datos de ESTE cliente');
  }

  // Lo que se quitó de la v459 y lo que va después de los ejemplos.
  {
    const js = await promptDe(crudoDe({ cliente: CLI, clave: '-KA', hoja: {}, ahora: aLas(1, 15) }));
    const s = js.systemPrompt;
    const sobra = [/letra por letra/, /## Ángulo/, /con sus mismas palabras/, /quedo (?:al )?pendiente/i, /## No digas/, /sin preguntarle/, /«Mi nombre es/, /Gusto en saludarlo|Es un gusto saludarlo/, /## El mensaje, en este orden/, /## El segundo punto/, /## La oración de trato/]
      .filter(rx => rx.test(s)).map(String);
    ok(!sobra.length, 'sin la base fija, los ángulos, «letra por letra», el cierre fijo, TRATO, SEGUNDOS ni la lista de lo que no dice', sobra.join(' '));
    // (v461: con el tono del chip, de ellos la voz; Suave, su idea y su tono o más cálido.)
    ok((P.TONO_POR_PRESION ? /Escribe uno NUEVO para este cliente\. De ellos toma su voz: cómo saluda, cómo se presenta, sus palabras y cómo se despide\. (?:Su idea también\.|Lo que pides es lo de «Qué buscas» y lo de abajo\.) El tono, el suyo o más cálido: va como dice «El tono de este mensaje» \(abajo\)\. No copies ninguno ni sus oraciones\./
                           : /Escribe uno NUEVO para este cliente con su misma manera y su misma idea; no copies ninguno ni sus frases largas\./).test(s) && /## Así se les escribe a otros clientes/.test(s) && !/Así le escribe Angel|como en los mensajes de Angel|como la escribe Angel/.test(s),
      'la sección «## Así se les escribe a otros clientes» (sin decir que son de Angel: con García firman como García) con la orden de escribir uno NUEVO sin copiar');
    ok(/Su cuenta, con # y en negritas: \*#01-01-08624-0081426\*/.test(s) && /Su atraso, en negritas: \*\$1,533\*/.test(s) && /Se llama señor Israel: así lo saludas/.test(s)
       && /Empieza así, tal cual \(es la tarde\): «[^»\n]*[Bb]uenas tardes[^»\n]*(?:Soy|Le habla|Le escribe|Mi nombre es) Angel Ubaldo, (?:soy )?gestor de cobranza de Banco Azteca\.»/.test(s) && /Tú: Angel Ubaldo/.test(s),
      'el cliente: la entrada tal cual (saludo de la hora, trato y nombre, presentación con el gestor real), la cuenta como la escribe Angel en negritas, el monto en negritas');
  }
  {
    const hoja = { cifra: 'sugerido', pagoSugerido: '600', tono: 'alta', telContacto: '8341234567', contexto: 'Mañana paso en la tarde', solucion: 'auto' };
    const js = await promptDe(crudoDe({ cliente: CLI, clave: '-KA', hoja, ahora: aLas(1, 15) }));
    const s = js.systemPrompt;
    const iEj = s.lastIndexOf('Ejemplo ');
    const lugar = ['Su pago sugerido es de *$600*.', 'intereses moratorios', 'Si gusta, también me puede marcar al 8341234567.', 'Tu paso es mañana en la tarde'].map(x => [x, s.indexOf(x)]);
    ok(lugar.every(([, i]) => i > iEj), 'lo que el caso obliga (pago sugerido, consecuencia de Presión Alta, teléfono, el día de la nota) va DESPUÉS de los ejemplos, concreto', lugar.filter(([, i]) => i <= iEj).map(([x]) => x).join(' · '));
    const ids = js.gestor.ejemplos;
    ok(!ids.some(id => E.SIN_SUPONER.has(id)) && ejemplosDe(s).every(t => !/\bhoy\b/i.test(t)) && ids.every(id => !E.EN_PRESENTE_RX.test(B.PLANTILLAS.find(p => p.id === id).t)),
      'con pago sugerido y el paso mañana: ningún ejemplo que no supone la cantidad, que dice «hoy» o que anda por la zona ahora', ids.join(' '));
    // (v477 r2 · La nota que dice cuándo pasas también lleva la oferta de pasar, tal cual: una más.)
    const conOfJ = !!(js.gestor.cierreAngel && js.gestor.cierreAngel.oferta);
    ok(js.gestor.literales.length === 3 + (conOfJ ? 1 : 0) && js.userPrompt.startsWith('Escribe el mensaje para este cliente.'),
      `las ${conOfJ ? 'cuatro' : 'tres'} oraciones tal cual van en la revisión (literales${conOfJ ? ', con la oferta de pasar' : ''}) y el pedido no dice «de hoy»`);
  }
  {
    const hojas = [['oferta del PAX', { oferta: 'Liquida con $3,500 hasta el 10 de octubre' }, /En lugar de preguntarle qué posibilidad tiene, le dices lo que tienes autorizado para su cuenta/], ['alternativa', { solucion: 'plan' }, /plan de pagos/],
      ['sin monto', { monto: false }, /Sin cantidades: sus ejemplos traen el monto de su cliente/], ['nota del gestor', { contexto: 'Dijo que hoy deposita' }, /Lo que dice tu nota, y va en el mensaje/]];
    const fallas = [];
    for (const [nom, hoja, rx] of hojas) {
      const js = await promptDe(crudoDe({ cliente: CLI, clave: '-KA', hoja, ahora: aLas(1, 15) }));
      const i = js.systemPrompt.search(rx);
      if (!(js.gestor && js.gestor.forma === 'angel') || i < js.systemPrompt.lastIndexOf('Ejemplo ')) fallas.push(nom);
    }
    ok(!fallas.length, 'la oferta del PAX, la alternativa, «sin cantidades» y la oración de la nota, después de los ejemplos', fallas.join(', '));
  }
  // Filtros por caso, en muchas generaciones.
  {
    const vistos = { sugerido: [], noche: [], otroDia: [], hombre: [], mujer: [], sin: [], sinG: [], manana: [] };
    for (let i = 0; i < 25; i++) {
      const cli = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-00814' + String(i).padStart(2, '0'), '83455501' + String(i).padStart(2, '0'));
      const mujer = clienteDe('MARIA GUADALUPE TORRES LUNA', '#01-01-09305-29100' + String(i).padStart(2, '0'), '83455502' + String(i).padStart(2, '0'));
      const sin = clienteDe('GARCIA', '#01-09-08806-00139' + String(i).padStart(2, '0'), '83455503' + String(i).padStart(2, '0'));
      vistos.sugerido.push(...(await promptDe(crudoDe({ cliente: cli, clave: '-Ks' + i, hoja: { cifra: 'sugerido', pagoSugerido: '600' }, ahora: aLas(1 + (i % 5), 15) }))).gestor.ejemplos);
      const nj = await promptDe(crudoDe({ cliente: cli, clave: '-Kn' + i, hoja: {}, ahora: aLas(1 + (i % 5), 20) }));
      vistos.noche.push(...nj.gestor.ejemplos.map((id, k) => ({ id, t: ejemplosDe(nj.systemPrompt)[k] })));
      const oj = await promptDe(crudoDe({ cliente: cli, clave: '-Ko' + i, hoja: { contexto: 'El viernes paso por su zona' }, ahora: aLas(1 + (i % 3), 11) }));
      vistos.otroDia.push(...oj.gestor.ejemplos.map((id, k) => ({ id, t: ejemplosDe(oj.systemPrompt)[k] })));
      vistos.hombre.push(...(await promptDe(crudoDe({ cliente: cli, clave: '-Kh' + i, ahora: aLas(1 + (i % 5), 16) }))).gestor.ejemplos);
      vistos.mujer.push(...(await promptDe(crudoDe({ cliente: mujer, clave: '-Km' + i, ahora: aLas(1 + (i % 5), 16) }))).gestor.ejemplos);
      const jsSin = await promptDe(crudoDe({ cliente: sin, clave: '-Ki' + i, ahora: aLas(1 + (i % 5), 16) }));
      vistos.sin.push(...jsSin.gestor.ejemplos);
      vistos.sinG.push(jsSin.gestor.ejemplos);
      vistos.manana.push(...(await promptDe(crudoDe({ cliente: cli, clave: '-Kd' + i, ahora: aLas(1 + (i % 5), 9) }))).gestor.ejemplos);
    }
    const P_ = id => B.PLANTILLAS.find(p => p.id === id);
    ok(!vistos.sugerido.some(id => E.SIN_SUPONER.has(id)), `con pago sugerido nunca p03 p09 p17 (${vistos.sugerido.length} ejemplos en 25 clientes)`);
    ok(vistos.noche.every(x => !E.EN_PRESENTE_RX.test(P_(x.id).t) && /buenas noches/i.test(x.t) && !/\bhoy\b/i.test(x.t) && /Que tenga una (?:excelente|muy buena) noche\.$/.test(x.t)),
      'de noche: «Buenas noches», «una excelente noche», sin «hoy» (es «mañana») y ninguno que anda por la zona ahora', vistos.noche.filter(x => /\bhoy\b/i.test(x.t) || E.EN_PRESENTE_RX.test(P_(x.id).t)).map(x => x.id).join(' '));
    ok(vistos.otroDia.every(x => !E.EN_PRESENTE_RX.test(P_(x.id).t) && !/\bhoy\b/i.test(x.t)) && vistos.otroDia.some(x => /viernes/.test(x.t)),
      'con «El viernes paso por su zona»: ninguno que anda por la zona ahora, el «hoy» de los demás dice «el viernes»');
    const todos = [...vistos.sugerido, ...vistos.hombre, ...vistos.mujer, ...vistos.sin, ...vistos.manana, ...vistos.noche.map(x => x.id), ...vistos.otroDia.map(x => x.id)];
    // (v466 · Sus 60 nuevos ya no traen «acomod»: p02 entra. La regla es la misma: ninguno con la palabra.)
    ok(!todos.some(id => /acomod/i.test(P_(id).t)) && (B.PLANTILLAS === B.PLANTILLAS_V466 || B.PLANTILLAS === B.PLANTILLAS_V477 || !todos.includes('p02')),
      `ningún ejemplo con «acomod» (vetado; en la v465, p02 «Estoy acomodando mi recorrido») (${todos.length} ejemplos)`);
    ok(!vistos.hombre.some(id => P_(id).ej === 'ju') && !vistos.mujer.some(id => P_(id).ej === 'jh'), 'al señor, ninguno de los que él escribió a la señorita Judith; a la señorita, ninguno de los del señor Juan Humberto');
    // r3 · Sin nombre seguro: también los que él escribió con nombre (se arman
    // con SU cliente de ejemplo), a lo más dos por prompt (el espejo del tope
    // del cliente con nombre); antes, solo las diez de la cuenta sin nombre.
    const conNombreEj = id => { const p = P_(id); return p.nombre !== 'sin' || (/\{aQuien\}/.test(p.t) && !!B.CLIENTES_DE_EJEMPLO[p.ej].nombre); };
    ok(vistos.sinG.every(g => g.filter(conNombreEj).length <= 2) && vistos.sin.some(conNombreEj) && new Set(vistos.sin).size > 12,
      `sin nombre seguro («GARCIA»): también los escritos con nombre, a lo más dos por prompt (${new Set(vistos.sin).size} distintos en 25 clientes)`, JSON.stringify(vistos.sinG.filter(g => g.filter(conNombreEj).length > 2)));
    const dSin = { trato: '', nombre: '', yo: 'Angel Ubaldo', yoPila: 'Angel', cuenta: '#', monto: 1, franja: 'tarde', anteriorHoy: false, minutos: Infinity };
    negativa(B.PLANTILLAS.filter(p => p.tipo === 'primer' && !B.noDisponible(p, dSin)).length === 10, 'con los datos de ESTE cliente (la v460 r2), al cliente sin nombre solo le servían las diez de la cuenta sin nombre');
    ok(!vistos.manana.some(id => P_(id).franja === 'tarde'), 'en la mañana nunca los que solo van de tarde');
    // Negativa: sin el filtro del pago sugerido, salen.
    const sinFiltro = B.PLANTILLAS.filter(p => p.tipo === 'primer').map(p => p.id).filter(id => E.SIN_SUPONER.has(id));
    negativa(sinFiltro.length === 3, 'sin el filtro, p03, p09 y p17 están entre los primeros mensajes');
  }
  // El tipo: primer mensaje / seguimiento, con el historial del crudo.
  {
    const cli = CLI, clave = '-Kt';
    const store = {};
    const g1 = await pedir(crudoDe({ cliente: cli, clave, ahora: aLas(1, 10), store }));
    guardar(store, g1.js);
    mandar(store, cli, clave, g1.js.final.texto, aLas(1, 10) + 60e3);
    const g2 = await pedir(crudoDe({ cliente: cli, clave, ahora: aLas(1, 10) + 40 * 60e3, store }));
    guardar(store, g2.js);
    const t2 = g2.js.gestor && g2.js.gestor.tipoAngel;
    // Lo que escribió el modelo con sus palabras (sin la huella de ninguna plantilla del banco, sin cuenta).
    const suyo = 'Buenas tardes, señor Israel. Le escribo de nuevo para saber cómo vamos con su pago; si ya pagó, me manda su comprobante y si no, me dice qué posibilidad tiene. Que tenga una excelente tarde.';
    mandar(store, cli, clave, suyo, aLas(1, 10) + 41 * 60e3);
    const g3 = await pedir(crudoDe({ cliente: cli, clave, ahora: aLas(1, 12), store }));
    const t3 = g3.js.gestor && g3.js.gestor.tipoAngel;
    ok(g1.js.gestor.tipoAngel === 'primer' && t2 === 'seguimiento' && t3 === 'seguimiento' && g3.js.gestor.ejemplos.every(id => id[0] === 's'),
      'primer mensaje → 40 min sin respuesta: seguimiento → el tercero (debajo del seguimiento que escribió el MODELO, sin cuenta): seguimiento', [g1.js.gestor.tipoAngel, t2, t3].join(' → '));
    ok(B.idDeTexto(suyo) === '', 'el seguimiento del modelo de la prueba no es de ninguna plantilla del banco (sin su huella)');
    // Negativa: sin los sellos de la palanca, el tercero volvía a primer mensaje (decidirTipo de la v432).
    const sinSellos = B.decidirTipo({ desdeCliente: JSON.parse(store['iaHistorial:tel:8345550099']).filter(t => t.quien === 'gestor'), cuenta: '#01-01-08624-0081426', fecha: P.ahoraLocal(new Date(aLas(1, 12))).fecha, ahoraMs: aLas(1, 12) });
    negativa(sinSellos.tipo === 'primer', 'sin reconocer el seguimiento del modelo (sin los sellos), el tercer mensaje del día volvía a «primer»', sinSellos.porque);
    // «Hace un momento» (s01, s03: 90 min) y «hace rato» (s16: 4 h) solo si aplica; s11 y s30 solo de tarde.
    const vistos90 = [], vistosTarde = [], vistosManana = [];
    for (let i = 0; i < 20; i++) {
      const cl = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-00815' + String(i).padStart(2, '0'), '83455504' + String(i).padStart(2, '0'));
      const st = {};
      const ini = aLas(1 + (i % 4), 9);
      mandar(st, cl, '-Kh' + i, `Buenos días, señor Israel. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta *${B.cuentaComoAngel(cl.numCliente)}* tiene *$1,533 de atraso*.`, ini);
      const lejos = await promptDe(crudoDe({ cliente: cl, clave: '-Kh' + i, ahora: ini + 150 * 60e3, store: st }));
      vistos90.push(...lejos.gestor.ejemplos);
      const tarde = await promptDe(crudoDe({ cliente: cl, clave: '-Kh' + i, ahora: ini + 7 * 3600e3, store: st }));
      vistosTarde.push(...tarde.gestor.ejemplos.map(id => ({ id, tipo: tarde.gestor.tipoAngel })));
      const man = await promptDe(crudoDe({ cliente: cl, clave: '-Kh' + i, ahora: ini + 60 * 60e3, store: st }));
      vistosManana.push(...man.gestor.ejemplos);
    }
    ok(!vistos90.some(id => ['s01', 's03'].includes(id)) && vistosManana.length && !vistosManana.some(id => ['s11', 's30'].includes(id)),
      '«hace un momento» (s01, s03) nunca 2½ horas después; s11 y s30 nunca en la mañana');
    ok(!vistosTarde.some(x => ['s01', 's03', 's16'].includes(x.id)), '7 horas después: ni «hace un momento» ni «hace rato»');
  }
  // r2 · Lo que encontraron los revisores en el prompt.
  {
    const sec = (sys, t) => { const i = sys.indexOf('## ' + t); if (i < 0) return ''; const j = sys.indexOf('\n## ', i + 3); return sys.slice(i, j < 0 ? undefined : j); };
    // La nota que un lector reconoce: su «Qué buscas» sin «sin preguntarle» (sus ejemplos preguntan y la revisión lo permite).
    const notas = ['no quiere que pase a su domicilio', 'quedó de dar abono de 500', 'solo está los fines de semana', 'dice que el sábado abona', 'dice que le pagan el viernes', 'me pidió que le escribiera'];
    const conNoPreguntar = [], delLector = [];
    for (const contexto of notas) {
      const crudo = crudoDe({ cliente: CLI, clave: '-KAp', hoja: { contexto }, ahora: aLas(1, 15) });
      const js = await promptDe(crudo);
      if (js.gestor && js.gestor.forma === 'angel' && /sin\s+preguntarle/i.test(js.systemPrompt)) conNoPreguntar.push(contexto);
      const lect = (P.casoGestorIA(IE.desdeCrudoIA(crudo).entrada, { ahora: new Date(aLas(1, 15)) }) || {}).lectura;
      if (lect && /sin\s+preguntarle/i.test(lect.busca || '')) delLector.push(contexto);
    }
    ok(!conNoPreguntar.length, `con ${notas.length} notas que los lectores reconocen, ningún prompt de la forma nueva dice «sin preguntarle»`, conNoPreguntar.join(' · '));
    negativa(delLector.length >= 3, `lo que escriben los lectores sí lo dice (${delLector.length} de ${notas.length}): sin quitarlo, entraba al prompt`);
    // De noche: tu paso y su abono son mañana (sus ejemplos ya dicen «mañana»).
    const jn = await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', ahora: aLas(1, 20) }));
    const ja = await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', hoja: { tono: 'alta' }, ahora: aLas(1, 20) }));
    const buscaN = sec(jn.systemPrompt, 'Qué buscas'), buscaA = sec(ja.systemPrompt, 'Qué buscas');
    // (v461: con Suave, «Qué buscas» no le pone día; con Media, «su abono mañana».)
    const jm = P.TONO_POR_PRESION ? await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', hoja: { tono: 'media' }, ahora: aLas(1, 20) })) : jn;
    const buscaM = sec(jm.systemPrompt, 'Qué buscas');
    // (v466 · Con PIDE_REQUERIDO lo que pide es su pago, con su monto: «su pago de *$1,375* mañana».)
    const AB = P.PIDE_REQUERIDO ? 'su pago de \\*\\$[\\d,]+\\*' : 'su abono';
    ok((P.TONO_POR_PRESION ? new RegExp(AB + ' mañana').test(buscaM) && !/\bhoy\b/.test(buscaM) : /con qué abono puede mañana/.test(buscaN)) && !/\bhoy\b/.test(buscaN)
       && new RegExp('Que mañana quede ' + AB).test(buscaA) && new RegExp('[Ll]o que pides es que mañana quede ' + AB).test(ja.systemPrompt)
       && jn.gestor.prohibir.some(x => /ya es de noche/.test(x.txt)) && jn.userPrompt.startsWith('Escribe el mensaje para este cliente.'),
      'de noche: «Qué buscas» y la viñeta de Presión Alta dicen «mañana» (no «hoy»), y la revisión lo cuida', buscaN.slice(0, 160) + ' | ' + buscaA.slice(0, 100));
    // La viñeta del primer mensaje según lo que hay; el sugerido no es su atraso.
    const jsin = await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', hoja: { monto: false }, ahora: aLas(1, 15) }));
    const jsug = await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', hoja: { cifra: 'sugerido', pagoSugerido: '600' }, ahora: aLas(1, 15) }));
    const jlib = await promptDe({ ...crudoLibreRef({ nombre: 'Juan Perez', tel: '8347771199', ahora: aLas(1, 15) }), hoja: { nombre: 'Juan Perez', telefono: '8347771199', detalle: '', lineas: '', monto: '', dias: '', cuenta: '', oferta: '', escena: 'visita', resultado: 'hoy', presion: 'media', relacion: 'deudor', solucion: 'auto', extension: 'normal' } });
    const viñeta = js => (sec(js.systemPrompt, 'El cliente').match(/- Es tu primer mensaje[^\n]*/) || [''])[0];
    // (v461: con el orden que escoge JS, «le das su cuenta (en el orden de abajo)».)
    ok((/la entrada ya trae tu presentación; después le das su cuenta, como en los ejemplos\.$/.test(viñeta(jsin)) || (P.TONO_POR_PRESION && /la entrada ya trae tu presentación; le das su cuenta \(en el orden de abajo\)\.$/.test(viñeta(jsin))))
       && /no la presentes como su atraso/.test(viñeta(jsug)) && !/su atraso, como|su atraso \(en el orden/.test(viñeta(jsug))
       && (!jlib.gestor || jlib.gestor.forma !== 'angel' || /^- Es tu primer mensaje de hoy: la entrada ya trae tu presentación, como en los ejemplos\./.test(viñeta(jlib)))
       && jsug.gestor.prohibir.some(x => /no es su atraso/.test(x.txt)),
      'el primer mensaje dice lo que hay: sin monto, solo la cuenta; con sugerido, que no lo presente como su atraso; sin cuenta ni monto, solo presentarse', [viñeta(jsin), viñeta(jsug), viñeta(jlib)].join(' | '));
    // «Más breve» cuenta lo que va tal cual.
    const jct = await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', hoja: { extension: 'corto', cifra: 'sugerido', pagoSugerido: '600', telContacto: '8341234567' }, ahora: aLas(1, 15) }));
    ok((P.TONO_POR_PRESION ? /Más breve que ellos \(el largo, abajo\)/.test(jct.systemPrompt) && /- Largo: de \d+ a \d+ palabras en total, contando la entrada y la despedida\./.test(jct.systemPrompt)
                           : /Más breve que ellos: de 3 a 6 oraciones en total, contando el saludo, la despedida y las que van tal cual/.test(jct.systemPrompt))
       // (v477 r2 · con el largo en palabras, la revisión ya no cuenta oraciones: cierre-v477.mjs.)
       && (P.CIERRE_V477 && P.TONO_POR_PRESION ? jct.gestor.libres === null : jct.gestor.libres[1] === 6),
      P.CIERRE_V477 && P.TONO_POR_PRESION ? 'Corto con pago sugerido y teléfono: «más breve», en palabras (la revisión ya no cuenta oraciones)'
        : 'Corto con pago sugerido y teléfono: «de 3 a 6 oraciones», contando las dos que van tal cual (lo mismo que cuenta la revisión)');
    // Con Presión Alta, de sus ejemplos solo la voz: ninguno que deje salida, dude o pregunte qué posibilidad tiene (si quedan).
    const vistosAlta = [];
    for (let i = 0; i < 12; i++) {
      const cl = i % 2 ? clienteDe('MARIA GUADALUPE TORRES LUNA', '#01-01-09305-29101' + String(i).padStart(2, '0'), '83455506' + String(i).padStart(2, '0'))
                       : clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-00816' + String(i).padStart(2, '0'), '83455505' + String(i).padStart(2, '0'));
      vistosAlta.push(...(await promptDe(crudoDe({ cliente: cl, clave: '-KAa' + i, hoja: { tono: 'alta' }, ahora: aLas(1 + (i % 5), 15) }))).gestor.ejemplos);
    }
    const P_A = id => B.PLANTILLAS.find(p => p.id === id).t;
    const conAlgo = vistosAlta.filter(id => E.SALIDA_RX.test(P_A(id)) || E.DUDA_RX.test(P_A(id)) || E.POSIBILIDAD_RX.test(P_A(id)));
    ok(vistosAlta.length >= 36 && !conAlgo.length, `Presión Alta de tarde (12 clientes): ningún ejemplo que deja salida, duda de que no ha pagado o pregunta qué posibilidad tiene (${vistosAlta.length} ejemplos)`, conAlgo.join(' '));
    // (v466 · Sus 60 nuevos ya no preguntan qué posibilidad tiene: la negativa mira los que él escribió, la v465.)
    negativa(B.PLANTILLAS_V465.filter(p => p.tipo === 'primer' && p.ej === 'jh' && (E.SALIDA_RX.test(p.t) || E.POSIBILIDAD_RX.test(p.t))).length >= 5, 'sin el filtro, la mayoría de los del señor Juan Humberto (como él los escribió) preguntan qué posibilidad tiene o dejan salida');
    const oa = (await promptDe(crudoDe({ cliente: CLI, clave: '-KAp', hoja: { tono: 'alta' }, ahora: aLas(1, 15) }))).systemPrompt;
    ok((P.TONO_POR_PRESION ? /Escribe uno NUEVO para este cliente\. De ellos toma su voz[^\n]*Lo que pides es lo de «Qué buscas» y lo de abajo\. El tono NO es el de ellos/
                           : /Escribe uno NUEVO para este cliente con su misma manera de escribir\. Lo que pides no es lo de ellos/).test(oa) && !/su misma idea|Su idea también/.test(oa),
      'con Presión Alta la orden es «su misma manera» (v461: «su voz», y el tono no es el de ellos), no «su misma idea»: lo que pide es lo de «Qué buscas»');
    // La redacción no dice que los ejemplos son de Angel: con García firman como García.
    const jg = await promptDe(crudoDe({ cliente: CLI, clave: '-KAg', gestor: 'Luis García', ahora: aLas(1, 15) }));
    const jgr = await promptDe(crudoRecado({ gestor: 'Luis García', ahora: aLas(1, 15) }));
    ok(jg.gestor.forma === 'angel' && !/[AÁ]ngel/.test(jg.systemPrompt) && jgr.gestor.forma === 'recado' && !/[AÁ]ngel/.test(jgr.systemPrompt),
      'con el gestor Luis García, ni el prompt del cobro ni el del recado dicen «Angel»', (jg.systemPrompt.match(/.{30}[AÁ]ngel.{30}/) || jgr.systemPrompt.match(/.{30}[AÁ]ngel.{30}/) || [''])[0]);
    // «a el» → «al» con límites Unicode: «me haría el favor» (q03) no sale «me haríal favor».
    const rotas = [];
    let conQ03 = 0;
    for (let i = 0; i < 12; i++) {
      const jq = await promptDe(crudoRecado({ hoja: { refTel: '84300022' + String(i).padStart(2, '0'), refContexto: 'quedo de avisarle' }, ahora: aLas(1 + (i % 5), 10 + (i % 8)) }));
      if ((jq.gestor.ejemplos || []).includes('q03')) conQ03++;
      if (/[À-ɏ](?:al|del)\s/u.test(jq.systemPrompt)) rotas.push((jq.systemPrompt.match(/\S*[À-ɏ](?:al|del)\s\S*/u) || [''])[0]);
    }
    for (const js of [jn, ja, jsin, jsug, jct, jg, jgr]) if (/[À-ɏ](?:al|del)\s/u.test(js.systemPrompt)) rotas.push((js.systemPrompt.match(/\S*[À-ɏ](?:al|del)\s\S*/u) || [''])[0]);
    ok(conQ03 > 0 && !rotas.length, `ninguna contracción rota («haríal») en ${12 + 7} prompts (q03, «me haría el favor», salió ${conQ03} veces)`, rotas.join(' · '));
    negativa(/haríal favor/.test(P.enDiaDeNota('me haría el favor hoy', 'mañana')) && !/haríal/.test(P.enDiaDeNota('me haría el favor hoy', 'mañana', { unicode: true })),
      'con \\b de ASCII (la de siempre, apagado), «me haría el favor» salía «me haríal favor»');
  }
  // Fuera de la forma del cobro: la v459. (El recado tiene sus propios
  // ejemplos, los del banco de recados: G.)
  {
    const fuera = [['comprobante', { contexto: 'Dice que ya pagó ayer' }], ['Saber qué pasó', { etapa: 'dialogo' }], ['notificación', { etapa: 'notificacion' }], ['líneas exactas', { lineas: '4' }]];
    const mal_ = [];
    for (const [nom, hoja] of fuera) {
      const js = await promptDe(crudoDe({ cliente: CLI, clave: '-KF', hoja, ahora: aLas(1, 15) }));
      if ((js.gestor && js.gestor.v >= 3) || /Así se les escribe/.test(js.systemPrompt)) mal_.push(nom);
    }
    ok(!mal_.length, 'el comprobante, «Saber qué pasó», la notificación y las líneas exactas siguen como en la v459', mal_.join(', '));
    const jr = await promptDe(crudoDe({ cliente: CLI, clave: '-KF', hoja: { relacion: 'referencia', refTel: '8341112233', refNombre: 'Rosa', refContexto: 'es su hermana' }, ahora: aLas(1, 15) }));
    ok(jr.gestor && jr.gestor.forma === 'recado' && /Así se les escribe a otras referencias/.test(jr.systemPrompt) && !/Así se les escribe a otros clientes/.test(jr.systemPrompt),
      'el recado sale con SUS ejemplos (los del banco de recados), no con los del cobro');
  }
}

// ── B · LA ROTACIÓN ────────────────────────────────────────────────────
if (E.IA_CON_EJEMPLOS) {
  console.log('\nB · la rotación: sin repetir a este cliente hasta agotar, regenerar trae otros, 40 clientes repartidos');
  // El revisor: dentro de cada vuelta ninguno repetido y nunca dos generaciones seguidas con uno igual.
  function revisarRotacion(gens, disponibles) {
    const fallas = [];
    for (let i = 1; i < gens.length; i++) if (gens[i].some(id => gens[i - 1].includes(id))) fallas.push(`la ${i + 1}ª repite de la ${i}ª`);
    const porVuelta = Math.floor(disponibles / gens[0].length);
    for (let a = 0; a + porVuelta <= gens.length; a += porVuelta) {
      const ids = gens.slice(a, a + porVuelta).flat();
      if (new Set(ids).size !== ids.length) fallas.push(`la vuelta que empieza en la ${a + 1}ª repite`);
    }
    return fallas;
  }
  const cli = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099');
  const store = {};
  const gens = [];
  let disp = 0;
  for (let i = 0; i < 30; i++) {
    const r = await pedir(crudoDe({ cliente: cli, clave: '-KR', ahora: aLas(1 + Math.floor(i / 3), 9 + 3 * (i % 3)), store }));
    guardar(store, r.js);
    gens.push(r.js.gestor.ejemplos);
    disp = disp || B.PLANTILLAS.filter(p => p.tipo === 'primer' && p.ej !== 'ju' && p.id !== 'p02').length;
  }
  const fallasR = revisarRotacion(gens, disp - 2);
  ok(!fallasR.length, `30 generaciones al mismo cliente (sin mandar, en 10 días): ninguna seguida con el mismo ejemplo y cada vuelta sin repetir (${new Set(gens.flat()).size} ejemplos distintos)`, fallasR.slice(0, 3).join(' | '));
  negativa(revisarRotacion([...gens.slice(0, 3), gens[2]], disp - 2).length > 0, 'el revisor caza una generación que repite la anterior');
  {
    const st = {};
    const a = await pedir(crudoDe({ cliente: cli, clave: '-KG', ahora: aLas(2, 15), store: st }));
    guardar(st, a.js);
    const b = await pedir(crudoDe({ cliente: cli, clave: '-KG', ahora: aLas(2, 15) + 90e3, store: st }));
    ok(a.js.gestor.ejemplos.every(id => !b.js.gestor.ejemplos.includes(id)) && a.js.final.texto !== b.js.final.texto,
      '«Generar otra vez» (sin mandar): otros ejemplos y otro texto', a.js.gestor.ejemplos.join(' ') + ' → ' + b.js.gestor.ejemplos.join(' '));
  }
  {
    // 40 clientes el mismo día con la memoria de variedad compartida (la de todos).
    const comun = {};
    const primeros = [];
    for (let i = 0; i < 40; i++) {
      const c = clienteDe(['ISRAEL MARTINEZ SOTO', 'JUAN PEREZ LOPEZ', 'MARIA GUADALUPE TORRES LUNA', 'ROSA ELENA DIAZ CRUZ'][i % 4], '#01-01-0' + (8600 + i) + '-00' + (71000 + i), '83455' + String(60000 + i));
      const st = { 'iaVar:ficha': comun['iaVar:ficha'] };
      const r = await pedir(crudoDe({ cliente: c, clave: '-KC' + i, ahora: aLas(3, 9) + i * 9 * 60e3, store: st }));
      if (r.js.memoriaEscrita && r.js.memoriaEscrita['iaVar:ficha']) comun['iaVar:ficha'] = r.js.memoriaEscrita['iaVar:ficha'];
      primeros.push(r.js.gestor.ejemplos[0]);
    }
    const cuenta = {};
    for (const id of primeros) cuenta[id] = (cuenta[id] || 0) + 1;
    const max = Math.max(...Object.values(cuenta));
    ok(Object.keys(cuenta).length >= 12 && max <= 5, `40 clientes del mismo día: el primer ejemplo repartido (${Object.keys(cuenta).length} distintos, el que más ${max} veces)`, JSON.stringify(cuenta));
    const nombreEnMemoria = /Israel|Maria Guadalupe|Rosa Elena|señor Juan\b/.test(comun['iaVar:ficha'] || '');
    ok(!nombreEnMemoria, 'el nombre de cada cliente fuera de la memoria de variedad de todos');
  }
  {
    // La palanca sobrevive a los mensajes por otra forma (la bolsa guarda dos rondas).
    const st = {};
    const a = await pedir(crudoDe({ cliente: cli, clave: '-KP', ahora: aLas(4, 10), store: st }));
    guardar(st, a.js);
    for (const hoja of [{ etapa: 'dialogo' }, { contexto: 'Dice que ya pagó ayer' }, { etapa: 'notificacion' }]) {
      const r = await pedir(crudoDe({ cliente: cli, clave: '-KP', hoja, ahora: aLas(4, 11), store: st }));
      guardar(st, r.js);
    }
    const ej = JSON.parse(st['iaPalancas:-KP']).flat().filter(x => x.startsWith('angel-ej:'));
    const b = await pedir(crudoDe({ cliente: cli, clave: '-KP', ahora: aLas(4, 12), store: st }));
    ok(ej.length >= 1 && a.js.gestor.ejemplos.every(id => !b.js.gestor.ejemplos.includes(id)),
      'la palanca «angel-ej:» sobrevive a tres mensajes por otra forma («Saber qué pasó», comprobante, notificación) y el siguiente cobro sigue la vuelta');
  }
}

// ── C · LA REVISIÓN DE LA FORMA NUEVA ──────────────────────────────────
console.log('\nC · la revisión (vGestor v3, forma «angel»)');
// Las opciones como las arma responderFinal (la receta del teléfono + el gestor).
function opcionesDe(entrada, gestor) {
  const receta = AP.recetaDelTelefono(entrada);
  const extra = Array.isArray(gestor.cifrasExtra) ? gestor.cifrasExtra : [];
  return { ...receta.opciones, gestor, cifrasEsperadas: [...(receta.opciones.cifrasEsperadas || []), ...extra], ...(extra.length ? { permitirCifras: true } : {}),
           lineasEsperadas: 0, situacion: receta.opciones.situacion || (entrada.opciones || {}).etapa };
}
const ENT = { tipo: 'cobranza', cliente: { nombre: 'FRANCISCO JAVIER RAMIREZ LUNA', numCliente: '01-01-09300-1774740', cuotaSemanal: 518, numeroPagos: 52, pagosRealizados: 9, tipo: 'convenio', diaPago: 'Sábado' },
              opciones: { variante: 'ficha', etapa: 'visita', objetivo: 'hoy', relacion: 'deudor', incluirMonto: true, montoManual: 1375, nombreGestor: 'Angel Ubaldo', perfil: 'regular', tono: TONO_BASE, extension: 'normal' }, memoria: {} };
const entradaCon = (o = {}, c = {}, m = {}) => ({ ...ENT, cliente: { ...ENT.cliente, ...c }, opciones: { ...ENT.opciones, ...o }, memoria: { ...m } });
const AHORA_C = new Date('2026-10-01T21:00:00Z');   // jueves 15:00 en Monterrey
const conEjemplos = (entrada, ahora = AHORA_C, crudo = null) => P.armarGestorIA(entrada, { ahora, ejemplos: c => E.elegirEjemplosAngel({ c, entrada, crudo, ahora }) });
// v461 r3 · El largo en palabras (Extensión × Presión) lo prueba tono-presion.mjs:
// aquí se prueban las demás reglas con textos de cualquier largo.
// v477 · La visita fuera de la oferta la prueba cierre-v477.mjs: aquí, los
// textos de siempre (con «y paso a su domicilio») llevan la oferta antes de la
// despedida, como la pondría el código (ponerOfertaV477), y esa regla no cuenta.
const sinLargo = g => {
  const g1 = g && P.TONO_POR_PRESION ? { ...g, prohibir: (g.prohibir || []).filter(x => !/^Largo: /.test(x.txt || '')), exigir: (g.exigir || []).filter(x => !/^el largo: /.test(x.txt || '')) } : g;
  return g1 && g1.cierreAngel ? { ...g1, prohibir: (g1.prohibir || []).filter(x => x.src !== P.VISITA_V477_SRC) } : g1;
};
const conOferta = (texto, gestor) => P.ponerOfertaV477(texto, gestor && gestor.cierreAngel ? gestor.cierreAngel.oferta : '');
const revisar = (texto, entrada, gestor) => G.validarSalidaIA(conOferta(texto, gestor), opcionesDe(entrada, sinLargo(gestor)));
const criticos = gr => gr.criticos.map(r => r.id + ': ' + r.detalle.slice(0, 160)).join(' | ');
{
  const e0 = entradaCon();
  const pr = conEjemplos(e0);
  const g = pr.gestor;
  const shown = g.ejemplos.map(id => B.PLANTILLAS.find(p => p.id === id));
  const dEste = { trato: 'señor', nombre: 'Francisco', cuenta: '#01-01-09300-1774740', monto: 1375, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' };
  // Una suya que NO vio (su manera, sin copiar los ejemplos que vio).
  const otra = B.PLANTILLAS.find(p => p.tipo === 'primer' && !g.ejemplos.includes(p.id) && !B.noDisponible(p, { ...dEste, anteriorHoy: false, minutos: Infinity }) && p.id !== 'p02'
    && !G.frasesCompartidasIA(G.cuerpoAngelIA(B.renderPlantilla(p, dEste)), g.textosEjemplo.map(G.cuerpoAngelIA), 12));
  const nuevo = B.renderPlantilla(otra, dEste);
  const grN = revisar(nuevo, e0, g);
  ok(grN.ok && !grN.avisos.some(a => a.id === 'gestor_copia'), `un modelo obediente que escribe a su manera para este cliente (${otra.id}) pasa sin críticos ni aviso de copia`, criticos(grN));
  // r3 · Copiar un ejemplo que vio ya no pasa con aviso: es crítico (en la fase
  // real 1, d40 era p24 entero). Una frase larga suya (12 palabras), aviso.
  const copia = B.renderPlantilla(shown[0], dEste);
  const grC = revisar(copia, e0, g);
  ok(!grC.ok && soloCalco(grC) && grC.avisos.some(a => a.id === 'gestor_copia'), `copiar un ejemplo que vio (${shown[0].id}) con los datos de este cliente: crítico por el calco («Es casi el Ejemplo…») y el aviso de copia`, criticos(grC) + ' · ' + grC.avisos.map(a => a.id).join(','));
  const frase = G.cuerpoAngelIA(g.textosEjemplo[0]).split(/(?<=[.!?])\s+/).find(x => x.split(/\s+/).length >= 14 && !/[*$#\d]/.test(x));
  const conFrase = frase ? nuevo.replace(/ Que tenga /, ' ' + frase + ' Que tenga ') : '';
  const grF = conFrase ? revisar(conFrase, e0, g) : null;
  ok(grF && grF.ok && grF.avisos.some(a => a.id === 'gestor_copia'), 'una frase larga de un ejemplo (12 palabras o más) en un mensaje suyo: pasa, con el aviso de copia', grF ? criticos(grF) : 'sin frase');
  const plantados = [
    ['los datos del cliente del ejemplo (Juan Humberto, su cuenta, $1,375)', B.renderPlantilla(B.PLANTILLAS.find(p => p.id === 'p01'), { ...B.CLIENTES_DE_EJEMPLO.jh, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' }), g],
    ['«Angel» siendo García', nuevo.replace('Soy Angel Ubaldo,', 'Soy García,').replace(/Soy Angel,/, 'Soy García,').replace('Que tenga', 'Angel le manda saludos. Que tenga'), null],
    ['sin la cuenta en el primer mensaje', nuevo.replace(/\*#01-01-09300-1774740\*/, 'su cuenta'), g],
    ['sin el monto en el primer mensaje', nuevo.replace(/ de \*\$1,375\*/g, '').replace(/\*\$1,375[^*]*\*/g, 'atraso'), g],
    ['«quedo pendiente»', nuevo.replace(/ Que tenga [^.]+\.$/, ' Quedo pendiente de su respuesta. Que tenga una excelente tarde.'), g],
    ['la despedida pegada («…, que tenga…»)', nuevo.replace(/\. Que tenga /, ', que tenga '), g],
    ['el saludo de otra hora', nuevo.replace('Buenas tardes', 'Buenos días').replace('buenas tardes', 'buenos días'), g],
    ['la despedida de otra hora (de noche, en la tarde)', nuevo.replace(/Que tenga [^.]+\.$/, 'Que tenga una excelente noche.'), g],
    ['sin presentarse con el gestor real', nuevo.replace(/(?:Soy|Le habla|Le escribe|Mi nombre es) [^,]+, (?:soy )?gestor de cobranza de Banco Azteca\./, 'Le escribo de Banco Azteca.'), g],
    ['«Controla»', nuevo.replace('Banco Azteca.', 'Controla Mx.'), g],
  ];
  const gGarcia = conEjemplos(entradaCon({ nombreGestor: 'García' })).gestor;
  for (const [nom, texto, gg] of plantados) {
    const eG = gg ? e0 : entradaCon({ nombreGestor: 'García' });
    const gr = revisar(texto, eG, gg || gGarcia);
    negativa(!gr.ok && gr.criticos.some(r => r.id === 'gestor' || r.id === 'cifras'), nom + ' → crítico', gr.ok ? 'pasó' : criticos(gr).slice(0, 140));
  }
  // José Ángel no es el gestor García.
  const eJA = entradaCon({ nombreGestor: 'García' }, { nombre: 'JOSE ANGEL RAMIREZ LUNA' });
  const gJA = conEjemplos(eJA);
  const tJA = B.renderPlantilla(otra, { ...dEste, nombre: gJA.gestor.nombreSaludo, yo: 'García', yoPila: 'García' });
  const grJA = revisar(tJA, eJA, gJA.gestor);
  ok(grJA.ok, `al cliente «José Ángel» con el gestor García, «Angel» en su nombre no cuenta («${gJA.gestor.nombreSaludo}»)`, criticos(grJA));
  // Las palabras que él usa pasan; lo demás de la lista se sigue cazando.
  // (v466 · Con PIDE_REQUERIDO «sector» ya no es de las suyas: Angel pidió que no se diga dónde anda.)
  const suyas = [...(P.PIDE_REQUERIDO ? [] : ['sector']), 'realizar', 'cubierto', 'podemos', 'si cuenta con', 'movimiento', 'vi que', 'me ayuda', 'que me dé'];
  const conSuyas = nuevo.replace(/ Que tenga /, P.PIDE_REQUERIDO ? ' Vi que todavía está pendiente; podemos ver si cuenta con algún movimiento cubierto, me ayuda que me dé su comprobante para realizar la revisión. Que tenga '
    : ' Vi que estoy por su sector; podemos ver si cuenta con algún movimiento cubierto, me ayuda que me dé su comprobante para realizar la revisión. Que tenga ');
  const grS = revisar(conSuyas, e0, g);
  ok(!grS.criticos.some(r => r.id === 'gestor'), `las palabras que él usa (${suyas.join(', ')}) no cuentan en la forma nueva`, criticos(grS));
  if (P.PIDE_REQUERIDO) {
    const grSec = revisar(nuevo.replace(/ Que tenga /, ' Hoy ando por su sector. Que tenga '), e0, g);
    negativa(!grSec.ok && grSec.criticos.some(r => r.id === 'gestor' && /no digas dónde andas/.test(r.detalle)), '«sector» (v466): no digas dónde andas → crítico', criticos(grSec));
  }
  const ajenas = ['su colonia', 'en la sucursal', 'veo que', 'se le ha complicado', 'intereses', 'ahorita', 'gracias'];
  const falla = ajenas.filter(a => revisar(nuevo.replace(/ Que tenga /, ` Le escribo por ${a} del pago. Que tenga `), e0, g).ok);
  negativa(!falla.length, 'lo demás de la lista se sigue cazando (' + ajenas.join(', ') + ')', falla.join(', '));
  negativa(B.PLANTILLAS.filter(p => G.NO_DECIR_GESTOR_IA.some(f => f.rx.test(B.renderPlantilla(p, { ...B.CLIENTES_DE_EJEMPLO[p.ej], franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' })))).length >= 55,
    'con la lista de siempre (la v459), sus mensajes caen casi todos: por eso la forma nueva revisa sin sus palabras');
  ok(G.NO_DECIR_EXENTAS_ANGEL_IA.every(n => G.NO_DECIR_GESTOR_IA.some(f => f.nombre === n)) && G.NO_DECIR_ANGEL_IA.length === G.NO_DECIR_GESTOR_IA.length - 2,
    'cada entrada que la forma nueva relaja existe en la lista de siempre (un nombre cambiado allá la dejaría entera)');
  // atenderlo / atenderla: el pago, no la persona.
  const eF = entradaCon({}, { nombre: 'MARIA GUADALUPE TORRES LUNA' });
  const gF = conEjemplos(eF).gestor;
  const tF = B.renderPlantilla(B.PLANTILLAS.find(p => p.id === 'p12'), { trato: 'señorita', nombre: 'Maria Guadalupe', cuenta: '#01-01-09300-1774740', monto: 1375, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' });
  ok(/atenderlo/.test(tF) && !revisar(tF, eF, gF).criticos.some(r => r.id === 'gestor'), 'a la señorita, «si todavía no ha podido atenderlo» (el pago) no cuenta como otra persona');
  negativa(!revisar(tF.replace(/ Que tenga /, ' Paso a saludarlo. Que tenga '), eF, gF).ok, 'a la señorita, «saludarlo» sí → crítico');
  // Lo ya mandado: la base igual no cuenta; el cuerpo copiado sí.
  const previo = B.renderPlantilla(otra, dEste);
  const mem = { misMensajes: '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ]\n· "' + previo.slice(0, 220) + '"', noRepetir: '[NO REPITAS]\n"' + previo + '"' };
  const eM = entradaCon({}, {}, mem);
  const gM = conEjemplos(eM).gestor;
  const otra2 = B.PLANTILLAS.find(p => p.tipo === 'primer' && p.id !== otra.id && p.ej === 'jh' && !gM.ejemplos.includes(p.id) && !G.frasesCompartidasIA(G.cuerpoAngelIA(B.renderPlantilla(p, dEste)), [G.cuerpoAngelIA(previo)], 9)
    && !G.frasesCompartidasIA(G.cuerpoAngelIA(B.renderPlantilla(p, dEste)), gM.textosEjemplo.map(G.cuerpoAngelIA), 12));
  const grBase = revisar(B.renderPlantilla(otra2, dEste), eM, gM);
  ok(!grBase.criticos.some(r => r.id === 'gestor'), `el segundo mensaje con la misma base (saludo, «Soy Angel Ubaldo, gestor de cobranza de Banco Azteca.», «Que tenga…») no es «Ya se lo dijiste igual»`, criticos(grBase));
  negativa(!revisar(previo, eM, gM).ok, 'el mismo cuerpo otra vez → «Ya se lo dijiste igual»');
  const viejos = P.anterioresDesdeIA(mem.misMensajes, mem.noRepetir);
  negativa(viejos.some(a => /gestor de cobranza de Banco Azteca/.test(a)), 'sin la base de Angel (la v459), lo ya mandado conservaba su presentación');
}
// r2 · Lo que encontraron los revisores en la revisión del cobro.
{
  const e0 = entradaCon();
  const g0 = conEjemplos(e0).gestor;
  // (v466 · Con PIDE_REQUERIDO, sin dónde anda y con su pago: «dígame si hoy puede realizar su pago de *$1,375*».)
  const T0 = P.PIDE_REQUERIDO
    ? 'Buenas tardes, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo para darle seguimiento a su cuenta *#01-01-09300-1774740*, que todavía me aparece con *$1,375 de atraso*. Si ya realizó su pago, envíeme el comprobante y lo reviso; si todavía no, dígame si hoy puede realizar su pago de *$1,375* y paso a su domicilio a recibirlo. Que tenga una excelente tarde.'
    : 'Buenas tardes, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy ando por su sector y su cuenta *#01-01-09300-1774740* todavía me aparece con *$1,375 de atraso*. Si ya realizó su pago, envíeme el comprobante y lo reviso; si todavía no, dígame qué posibilidad tiene y paso a su domicilio por su abono. Que tenga una excelente tarde.';
  const pasa = (t, e = e0, g = g0) => { const gr = revisar(t, e, g); return gr.ok ? '' : criticos(gr).slice(0, 160); };
  ok(!pasa(T0), 'el mensaje de base de esta sección pasa', pasa(T0));
  // La despedida: la fórmula y nada más. Lo que se meta dentro o detrás se revisa.
  const desp = [
    ['buró dentro de la despedida', T0.replace(/Que tenga una excelente tarde\.$/, 'Que tenga buena tarde; si no paga, lo reporto a buró.')],
    ['un descuento sin PAX dentro de la despedida', T0.replace(/Que tenga una excelente tarde\.$/, 'Que tenga buena tarde; puede liquidar con el 50% de descuento.')],
    ['«quedo pendiente» dentro de la despedida', T0.replace(/Que tenga una excelente tarde\.$/, 'Que tenga buena tarde, quedo pendiente.')],
    ['algo detrás de la despedida', T0 + ' Si no paga, lo reporto a buró.'],
  ];
  for (const [nom, t] of desp) negativa(!!pasa(t), nom + ' → crítico', pasa(t) || 'pasó');
  const gG = conEjemplos(entradaCon({ nombreGestor: 'García' })).gestor;
  const TG = T0.replace('Soy Angel Ubaldo,', 'Soy García,');
  ok(!pasa(TG, entradaCon({ nombreGestor: 'García' }), gG), 'con García, el de base pasa', pasa(TG, entradaCon({ nombreGestor: 'García' }), gG));
  negativa(!!pasa(TG.replace(/Que tenga una excelente tarde\.$/, 'Que tenga buena tarde, Angel le manda saludos.'), entradaCon({ nombreGestor: 'García' }), gG), '«Angel» con García dentro de la despedida → crítico');
  // Las formas naturales que la revisión rechazaba de más.
  const naturales = [
    ['«…, soy Angel Ubaldo,» en minúscula', T0.replace('Francisco. Soy Angel Ubaldo,', 'Francisco, soy Angel Ubaldo,')],
    ['«Gestor de Cobranza»', T0.replace('gestor de cobranza', 'Gestor de Cobranza')],
    ['«gestor de cobranza en Banco Azteca»', T0.replace('gestor de cobranza de Banco', 'gestor de cobranza en Banco')],
    ['«¡Que tenga …!»', T0.replace(/Que tenga una excelente tarde\.$/, '¡Que tenga una excelente tarde!')],
    ['«Le saluda Angel Ubaldo»', T0.replace('Soy Angel Ubaldo', 'Le saluda Angel Ubaldo')],
    ['«Ángel» con acento', T0.replace('Soy Angel Ubaldo', 'Soy Ángel Ubaldo')],
    ['«la tengo» (la cuenta) a un señor', T0.replace('envíeme el comprobante y lo reviso', 'envíeme el comprobante, yo la tengo pendiente')],
  ];
  const deMas = naturales.filter(([, t]) => pasa(t)).map(([n, t]) => n + ': ' + pasa(t));
  ok(!deMas.length, `formas naturales que ya no se rechazan de más (${naturales.map(x => x[0]).join(', ')})`, deMas.join(' | '));
  // Los nombres sin distinguir acentos: el gestor capturado sin ellos, el cliente José Ángel con García.
  const eGa = entradaCon({ nombreGestor: 'Garcia' });
  ok(!pasa(T0.replace('Soy Angel Ubaldo,', 'Soy García,'), eGa, conEjemplos(eGa).gestor), 'el gestor capturado «Garcia» que el modelo escribe «García»: su presentación vale');
  const eJA = entradaCon({ nombreGestor: 'García' }, { nombre: 'JOSE ANGEL RAMIREZ LUNA' });
  const gJA = conEjemplos(eJA).gestor;
  const tJA = TG.replace('señor Francisco', 'señor José Ángel');
  ok(!pasa(tJA, eJA, gJA), 'al cliente JOSE ANGEL con García, «señor José Ángel» (con acentos) no es «Angel»', pasa(tJA, eJA, gJA));
  negativa(!!pasa(TG.replace('Francisco.', 'Francisco. Le saluda también Ángel.'), entradaCon({ nombreGestor: 'García' }), gG), '«Ángel» (con acento) con García y un cliente que no se llama así → crítico');
  // Los días de atraso, sin monto: los que son (la v459 los fijaba).
  const eD = entradaCon({ incluirMonto: false, atraso: 21 });
  const gD = conEjemplos(eD).gestor;
  const TD = T0.replace('todavía me aparece con *$1,375 de atraso*', 'me aparece con 21 días de atraso').replace(' de *$1,375*', '');
  ok(gD.forma === 'angel' && !pasa(TD, eD, gD), 'sin monto y con 21 días de atraso: «21 días de atraso» pasa', pasa(TD, eD, gD));
  negativa(!!pasa(TD.replace('21 días', '12 días'), eD, gD) && !!pasa(TD.replace('21 días', '45 días'), eD, gD) && !!pasa(TD.replace(' con 21 días de atraso', ' con atraso'), eD, gD),
    '«12 días» o «45 días» cuando son 21, o el primer mensaje sin sus días → crítico');
  // Lo ya mandado: las cifras son datos, no palabras.
  const A1 = 'Buenas tardes, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy ando por su zona y reviso la cuenta *#01-01-09300-1774740* que me aparece con *$1,375 de atraso*. Dígame cómo va con eso. Que tenga una excelente tarde.';
  const B1 = 'Buenas tardes, señor Francisco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Antes de pasar le escribo por la cuenta *#01-01-09300-1774740* que me aparece con *$1,375 de atraso*. Si ya realizó su pago, envíeme el comprobante; si no, '
    + (P.PIDE_REQUERIDO ? 'dígame si hoy puede realizar su pago de *$1,375* y paso a su domicilio.' : 'dígame qué posibilidad tiene y paso a su domicilio.') + ' Que tenga una excelente tarde.';
  const memC = { misMensajes: '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ]\n· "' + A1 + '"' };
  const eC = entradaCon({}, {}, memC);
  const gC = conEjemplos(eC).gestor;
  ok(!/Ya se lo dijiste igual/.test(pasa(B1, eC, gC)), 'dos primeros mensajes que solo comparten «la cuenta *#…* que me aparece con *$…* de atraso» no son «Ya se lo dijiste igual»', pasa(B1, eC, gC));
  const repetida = 'Le escribo porque quiero saber cómo va con su pago de esta semana antes de pasar por su domicilio.';
  const A2 = A1.replace('Dígame cómo va con eso.', repetida), B2 = B1.replace('Antes de pasar le escribo', repetida + ' Le escribo');
  const eC2 = entradaCon({}, {}, { misMensajes: '[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ]\n· "' + A2 + '"' });
  negativa(revisar(B2, eC2, conEjemplos(eC2).gestor).criticos.some(r => /Ya se lo dijiste igual|Otra versión: no repitas/.test(r.detalle)), 'la misma oración sin cifras, repetida → fallo de variedad');
  // De noche: tu paso es mañana.
  const NOCHE = new Date('2026-10-02T02:00:00Z');
  const gN = conEjemplos(e0, NOCHE).gestor;
  const TN = T0.replace('Buenas tardes', 'Buenas noches').replace('una excelente tarde', 'una excelente noche').replace('Hoy ando por su sector y su', 'Su').replace('dígame si hoy puede', 'dígame si puede').replace('y paso a su domicilio', 'y mañana paso a su domicilio');
  ok(!pasa(TN, e0, gN), 'de noche, «mañana paso a su domicilio» pasa', pasa(TN, e0, gN));
  negativa(!!pasa(TN.replace('mañana paso', 'hoy mismo paso'), e0, gN) && !!pasa(TN.replace('mañana paso', 'al rato paso'), e0, gN), 'de noche, «hoy mismo paso» o «al rato paso» → crítico');
  // El pago sugerido no es su atraso; la oferta del PAX con sus cifras; Presión Alta sin la pregunta ni la salida; la hora de la nota con su preposición.
  const eS = entradaCon({ montoPropuesto: 600 });
  const prS = conEjemplos(eS);
  const tS = obedienteDe(prS.systemPrompt);
  ok(!pasa(tS, eS, prS.gestor), 'con pago sugerido, el modelo obediente pasa', pasa(tS, eS, prS.gestor));
  negativa(!!pasa(tS.replace(/ Que tenga /, ' Su cuenta me aparece con *$600 de atraso*. Que tenga '), eS, prS.gestor), '«*$600 de atraso*» cuando $600 es el pago sugerido → crítico');
  const eO = entradaCon({ oferta: 'Liquida con $3,500 hasta el 10 de octubre' });
  const prO = conEjemplos(eO);
  const tO = obedienteDe(prO.systemPrompt);
  ok(!pasa(tO, eO, prO.gestor) && /3,500/.test(tO), 'con la oferta del PAX, el modelo obediente (que la ofrece) pasa', pasa(tO, eO, prO.gestor));
  negativa(/cifras de lo que tienes autorizado para su cuenta/.test(pasa(tO.replace(/ Para su cuenta le tengo autorizado un pago de [^.]+\./, ''), eO, prO.gestor)), 'sin ofrecer lo autorizado → crítico (como en la v459)');
  const eA = entradaCon({ tono: 'alta' });
  const prA = conEjemplos(eA);
  const tA = obedienteDe(prA.systemPrompt);
  ok(!pasa(tA, eA, prA.gestor), 'con Presión Alta, el modelo obediente pasa', pasa(tA, eA, prA.gestor));
  negativa(['Dígame qué posibilidad tiene.', 'Quizá ya realizó algún pago.', 'Cualquiera de esas opciones está bien.'].every(x => !!pasa(tA.replace(/ Que tenga /, ' ' + x + ' Que tenga '), eA, prA.gestor)),
    'con Presión Alta, «qué posibilidad tiene», «quizá ya…» o «cualquiera de esas opciones está bien» → crítico');
  const eH = entradaCon({ contexto: 'Mañana paso en la tarde' });
  const prH = conEjemplos(eH);
  const tH = obedienteDe(prH.systemPrompt);
  ok(!pasa(tH, eH, prH.gestor) && /mañana en la tarde/.test(tH), 'con la nota «Mañana paso en la tarde», el modelo obediente pasa', pasa(tH, eH, prH.gestor));
  // (v477 r2 · Con la oferta, la hora de tu nota también va en ella, tal cual, y `revisar` la vuelve a
  // poner: aquí, la revisión directa con la hora cambiada en todo el texto.)
  const ofH = P.CIERRE_V477 && prH.gestor.cierreAngel && prH.gestor.cierreAngel.oferta;
  const malH = ofH ? criticos(G.validarSalidaIA(P.ponerOfertaV477(tH, ofH).split('mañana en la tarde').join('mañana temprano'), opcionesDe(eH, sinLargo(prH.gestor))))
    : pasa(tH.replace('mañana en la tarde', 'mañana temprano'), eH, prH.gestor);
  negativa(/la hora de tu nota/.test(malH), 'con la nota «en la tarde», «temprano» → crítico (la despedida «una excelente tarde» ya no lo cumple)', malH);
}
// En toda la matriz de chips: el modelo obediente pasa.
{
  const chips = [{}, { tono: 'suave' }, { tono: 'alta' }, { extension: 'detallado' }, { extension: 'corto' }, { etapa: 'seguimiento' },
    { montoPropuesto: 600 }, { oferta: 'Liquida con $3,500 hasta el 10 de octubre' }, { solucion: 'plan' }, { solucion: 'liquidacion' }, { solucion: 'abono' },
    { telefono: '834 123 4567' }, { incluirMonto: false }, { contexto: 'trabaja en la mañana, paso en la tarde' }, { contexto: 'Mañana paso por su zona' },
    { contexto: 'Dijo que hoy deposita' }, { contexto: 'le molesta que le escriban' }, { contexto: 'no contesta' }, { contexto: 'buen cliente, siempre paga' },
    { contexto: 'no quiere que pase a su domicilio' }, { contexto: 'quiere liquidar' }, { contexto: 'pidió que le revisara una oferta' }, { contexto: 'pidió información de cuánto debe' },
    { contexto: 'me pidió que le escribiera hoy' }, { contexto: 'le pagan el viernes' }, { contexto: 'solo está el fin de semana' }, { contexto: 'dice que le espere a la próxima semana' },
    { contexto: 'pidió que pasara mañana a las 5, falta que confirme' }, { contexto: 'su esposa es la que contesta' }, { contexto: 'el lunes quedó de dar 500 y no dio' },
    { contexto: 'trabaja de noche' }, { contexto: 'ando en Jaumave' }, { contexto: 'le escribí el martes y no contestó' },
    { acuerdo: { fechaTxt: '3 de octubre', montoTxt: '$500', monto: 500 } }, { nombreGestor: 'García' }, { nombreGestor: 'Carlos Camacho' }];
  const clientes = [{}, { nombre: 'MARIA GUADALUPE TORRES LUNA' }, { nombre: 'GARCIA' }, { numCliente: '0101093001774740' }];
  const horas = [new Date('2026-10-01T15:00:00Z'), new Date('2026-10-01T21:00:00Z'), new Date('2026-10-02T02:00:00Z')];
  let n = 0, aLaV459 = 0;
  const fallas = [], fallasCopia = [];
  for (const o of chips) for (const c of clientes) for (const ahora of horas) {
    const e = entradaCon(o, c);
    const pr = conEjemplos(e, ahora);
    // «No quiere que pase a su domicilio»: todos sus ejemplos ofrecen pasar; si la
    // nota los prohíbe todos (al cliente sin nombre solo le sirven diez), la v459.
    if (pr && pr.gestor && pr.gestor.v === 2 && /no quiere que pase/.test(o.contexto || '')) { aLaV459++; continue; }
    if (!pr || !pr.gestor || pr.gestor.forma !== 'angel') { fallas.push(JSON.stringify(o) + ' ' + JSON.stringify(c) + ' sin la forma nueva'); continue; }
    n++;
    for (const cual of [0, 1]) {
      const t = obedienteDe(pr.systemPrompt, { cual });
      const gr = revisar(t, e, pr.gestor);
      if (!gr.ok) fallas.push(`${JSON.stringify(o)} ${c.nombre || c.numCliente || ''} ${ahora.toISOString().slice(11, 13)}h ej${cual}: ${criticos(gr).slice(0, 220)} «${process.env.VER_TODO ? t : t.slice(0, 120)}…»`);
      // r3 · Copiar un ejemplo: lo único que no pasa es el calco (su manera no se castiga).
      const tc = copiaDe(pr.systemPrompt, { cual });
      const grc = revisar(tc, e, pr.gestor);
      if (grc.ok || !soloCalco(grc)) fallasCopia.push(`${JSON.stringify(o)} ${c.nombre || c.numCliente || ''} ${ahora.toISOString().slice(11, 13)}h ej${cual}: ${grc.ok ? 'pasó' : criticos(grc).slice(0, 220)} «${tc.slice(0, 100)}…»`);
    }
  }
  ok(!fallas.length && n > 400, `un modelo obediente (la entrada, una oración de cada ejemplo y lo que el caso obliga) pasa en toda la matriz: ${n} prompts × 2 (${chips.length} chips × ${clientes.length} clientes × mañana, tarde y noche${aLaV459 ? `; ${aLaV459} con «no quiere que pase a su domicilio» y ningún ejemplo que no lo ofrezca, con la v459` : ''})`, fallas.slice(0, 3).join(' | '));
  ok(!fallasCopia.length, `copiar un ejemplo para este cliente en la misma matriz: el único crítico es el calco (las demás reglas no castigan su manera)`, fallasCopia.slice(0, 3).join(' | '));
}

// ── D · EL RESPALDO EN EL HANDLER ──────────────────────────────────────
if (E.IA_CON_EJEMPLOS) {
  console.log('\nD · el banco como respaldo cuando la IA falla (Gemini simulado; tarda unos 15 s de verdad)');
  const cli = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099');
  {
    const r = await pedir(crudoDe({ cliente: cli, clave: '-KD0', ahora: aLas(1, 15) }));
    const pals = r.js.palancas || [];
    ok(r.js.modelo !== 'banco' && r.js.final.ok && r.js.final.revision.ok && r.llamadas === 1 && r.js.respaldo && /^p\d\d$/.test(r.js.respaldo.id) && !pals.some(x => /^banco/.test(x)) && pals.some(x => x.startsWith('angel-ej:')),
      'Gemini contesta bien: sale el MODELO (1 llamada), el banco no se usa (sin «banco:»/«banco-ya:» nuevas) y la respuesta dice qué respaldo había', `${r.js.modelo} · ${r.llamadas} · ${JSON.stringify(pals)}`);
    ok(/ángulo:\s+ejemplos de Angel · (?:[ps]\d\d ?){3}\(primer mensaje\)/.test(r.js.diagnostico || ''), 'el diagnóstico dice qué ejemplos vio', (r.js.diagnostico || '').match(/ángulo:.*$/m)?.[0]);
  }
  const fallos = [
    ['429', '429', /Gemini 429/], ['aborto a los 8,6 s', 'aborto', /no contestó en 8\.5 s/], ['página HTML 5xx', 'html', /Gemini 502: Gemini contestó HTTP 502 \(502 Bad Gateway/],
    ['respuesta vacía', 'vacia', /sin texto: El modelo no devolvió texto/], ['bloqueada', 'bloqueada', /sin texto: El filtro de seguridad bloqueó/],
    ['la revisión no pasa tras las vueltas', 'mal', /la revisión no pasó \(.*gestor.*\) tras las vueltas/], ['sin tiempo para la 2ª vuelta', 'lento-mal', /la revisión no pasó .*y no hubo tiempo para la 2ª vuelta/],
    // r2: la 1ª no pasa y la 2ª da 429: el motivo lo dice (CLAUDE.md §8).
    ['la 1ª no pasa y la 2ª vuelta da 429', 'mal-429', /la revisión no pasó \(.*\) · la 2ª vuelta falló: Resource has been exhausted/],
  ];
  for (const [nom, modo, rx] of fallos) {
    const store = {};
    const r = await pedir(crudoDe({ cliente: cli, clave: '-KD' + modo, ahora: aLas(1, 15), store }), { final: true }, modo);
    const f = r.js.final || {};
    const pals = r.js.palancas || [];
    const diag = (r.js.diagnostico || '').match(/ángulo:.*$/m)?.[0] || '';
    ok(r.js.modelo === 'banco' && f.ok && f.banco && rx.test(f.banco.respaldo || '') && /^respaldo · p\d\d · |ángulo:\s+respaldo · p\d\d /.test(diag) && /porque: /.test(diag)
       && pals.some(x => x.startsWith('banco:')) && pals.some(x => x.startsWith('banco-ya:')) && pals.some(x => x.startsWith('angel-ej:')) && r.ms < 10000
       // r2: el aborto, contado desde la entrada al handler, en 8,6 s (el reloj de la 1ª cuenta desde t0); el resumen con un solo punto.
       && (modo !== 'aborto' || r.ms <= 8600) && !/\.\.$/.test(f.revision && f.revision.resumen || '')
       && B.verificarTextoBanco(f.texto, { trato: 'señor', nombre: 'Israel', yo: 'Angel Ubaldo', yoPila: 'Angel', cuenta: '#01-01-08624-0081426', monto: 1533, franja: 'tarde' }, 'primer').length === 0,
      `${nom}: sale el banco con el motivo («${(f.banco && f.banco.respaldo || '').slice(0, 60)}»), sus palancas y la de los ejemplos, en ${(r.ms / 1000).toFixed(1)} s (${r.llamadas} llamada(s))`,
      `${r.js.modelo} · ${JSON.stringify(f.banco && f.banco.respaldo)} · ${diag} · ${r.ms} ms · ${JSON.stringify(pals)}`);
  }
  {
    // Fuera del alcance del banco (con nota, Presión Alta): como en la v459.
    const r1 = await pedir(crudoDe({ cliente: cli, clave: '-KDf1', hoja: { tono: 'alta' }, ahora: aLas(1, 15) }), { final: true }, '429');
    ok(r1.js.final && r1.js.final.ok === false && /Resource has been exhausted/.test(r1.js.final.motivo) && r1.js.modelo !== 'banco',
      'fuera del alcance (Presión Alta) con 429: final.ok false con el motivo, como en la v459', JSON.stringify(r1.js.final && r1.js.final.motivo));
    const r2 = await pedir(crudoDe({ cliente: cli, clave: '-KDf2', hoja: { contexto: 'trabaja en la mañana' }, ahora: aLas(1, 15) }), { final: true }, 'mal');
    ok(r2.js.final && r2.js.final.ok === true && r2.js.final.revision && r2.js.final.revision.ok === false && r2.js.modelo !== 'banco',
      'fuera del alcance (con nota) y la revisión no pasa: el texto marcado, como en la v459');
    const r3 = await pedir(crudoDe({ cliente: cli, clave: '-KDf3', hoja: { contexto: 'trabaja en la mañana' }, ahora: aLas(1, 15) }), { final: true }, 'lento-mal');
    ok(r3.js.final && r3.js.final.pendiente === 'correccion' && r3.js.final.correccion, 'fuera del alcance y sin tiempo: la segunda vuelta se pide aparte, como en la v459');
  }
  {
    // La vuelta del banco solo avanza cuando se usó.
    const st = {};
    const ya = () => (JSON.parse(st['iaPalancas:-KDv'] || '[]').flat().filter(x => x.startsWith('banco-ya:')).pop() || '');
    const a = await pedir(crudoDe({ cliente: cli, clave: '-KDv', ahora: aLas(2, 10), store: st }));
    guardar(st, a.js);
    const ya1 = ya();
    const b = await pedir(crudoDe({ cliente: cli, clave: '-KDv', ahora: aLas(2, 11), store: st }), { final: true }, '429');
    guardar(st, b.js);
    const ya2 = ya();
    // r2: tres generaciones por el modelo después del respaldo (la bolsa guarda
    // dos rondas: con una sola, una regresión del arrastre no se veía).
    const tras = [];
    for (const h of [12, 13, 14]) {
      const c = await pedir(crudoDe({ cliente: cli, clave: '-KDv', ahora: aLas(2, h), store: st }));
      guardar(st, c.js);
      tras.push({ ya: ya(), modelo: c.js.modelo });
    }
    ok(ya1 === '' && new RegExp('\\+' + b.js.respaldo.id + '@').test(ya2) && tras.every(x => x.ya === ya2 && x.modelo !== 'banco'),
      'la vuelta del banco: no avanza con el modelo, avanza cuando el banco respondió, y las tres generaciones siguientes por el modelo la arrastran sin tocarla', `«${ya1}» → «${ya2}» → ${tras.map(x => '«' + x.ya + '»').join(' → ')}`);
    // Negativa: sin el arrastre (la condición de la v459, «!banco»: con el
    // respaldo calculado no se copiaba), la vuelta se pierde a la segunda.
    const st2 = {};
    const ya_ = () => (JSON.parse(st2['iaPalancas:-KDw'] || '[]').flat().filter(x => x.startsWith('banco-ya:')).pop() || '');
    const sinArrastre = js => { const me = { ...(js.memoriaEscrita || {}) }; const k = 'iaPalancas:-KDw'; if (me[k]) { const r = JSON.parse(me[k]); r[r.length - 1] = r[r.length - 1].filter(x => !x.startsWith('banco-ya:')); me[k] = JSON.stringify(r); } return { memoriaEscrita: me }; };
    guardar(st2, (await pedir(crudoDe({ cliente: cli, clave: '-KDw', ahora: aLas(3, 10), store: st2 }))).js);
    guardar(st2, (await pedir(crudoDe({ cliente: cli, clave: '-KDw', ahora: aLas(3, 11), store: st2 }), { final: true }, '429')).js);
    for (const h of [12, 13]) guardar(st2, sinArrastre((await pedir(crudoDe({ cliente: cli, clave: '-KDw', ahora: aLas(3, h), store: st2 }))).js));
    negativa(ya_() === '', 'sin el arrastre de «banco-ya:» en las generaciones por el modelo, la vuelta del banco se pierde a la segunda (la prueba de arriba lo caza)', ya_());
  }
  {
    // r2 · El banco de respaldo reconoce el seguimiento que escribió el modelo
    // (los sellos de 'angel-ej:'): el primero del modelo se mandó, después su
    // seguimiento con sus palabras (sin la cuenta ni la huella del banco), y el
    // tercero da 429 → el respaldo es un seguimiento, como los ejemplos.
    const cl = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099');
    const st = {}, clave = '-KDseg';
    const g1 = await pedir(crudoDe({ cliente: cl, clave, ahora: aLas(4, 15), store: st }));
    guardar(st, g1.js);
    mandar(st, cl, clave, g1.js.final.texto, aLas(4, 15) + 60e3);
    const g2 = await pedir(crudoDe({ cliente: cl, clave, ahora: aLas(4, 15) + 30 * 60e3, store: st }));
    guardar(st, g2.js);
    const suyo = 'Hola, buenas tardes, señor Israel. Le vuelvo a escribir porque sigo sin saber cómo va lo de su pago de esta semana. Si ya lo hizo, me manda su comprobante por favor; si no, dígame qué posibilidad tiene y paso con usted. Que tenga una excelente tarde.';
    mandar(st, cl, clave, suyo, aLas(4, 15) + 31 * 60e3);
    const t3 = aLas(4, 15) + 70 * 60e3;
    const g3 = await pedir(crudoDe({ cliente: cl, clave, ahora: t3, store: st }), { final: true }, '429');
    ok(B.idDeTexto(suyo) === '' && g2.js.gestor.tipoAngel === 'seguimiento' && g3.js.modelo === 'banco' && g3.js.gestor.tipoAngel === 'seguimiento' && g3.js.respaldo && g3.js.respaldo.tipo === 'seguimiento',
      'el tercero del día con 429, debajo del seguimiento que escribió el modelo: el respaldo es un seguimiento (como los ejemplos), no otro primer mensaje', `${g3.js.gestor.tipoAngel} / ${JSON.stringify(g3.js.respaldo)}`);
    const crudo3 = crudoDe({ cliente: cl, clave, ahora: t3, store: st });
    const ent3 = IE.desdeCrudoIA(crudo3).entrada;
    const conS = B.armarBancoAngel(ent3, { crudo: crudo3, ahora: new Date(t3), tambienSeguimiento: E.seguimientoDelModelo(ent3) });
    const sinS = B.armarBancoAngel(ent3, { crudo: crudo3, ahora: new Date(t3) });
    negativa(conS && conS.tipo === 'seguimiento' && sinS && sinS.tipo === 'primer', 'sin los sellos (armarBancoAngel como en la v459), el respaldo escribía un primer mensaje con la cuenta y el monto', sinS && sinS.diag && sinS.diag.porque);
  }
  {
    const sp = await pedir(crudoDe({ cliente: cli, clave: '-KDs', ahora: aLas(1, 15) }), { solo_prompt: true });
    ok(!/^BANCO ·/.test(sp.js.systemPrompt) && /Así se les escribe a otros clientes/.test(sp.js.systemPrompt) && sp.js.respaldo && /^p\d\d$/.test(sp.js.respaldo.id) && sp.llamadas === 0,
      'solo_prompt: el prompt del modelo (no «BANCO · id») y respaldo.id, sin llamar al modelo');
  }
  {
    // Negativa: sin el respaldo (el modo final de la v459 con los ejemplos), el 429 se queda sin mensaje.
    const r = await pedir(crudoDe({ cliente: cli, clave: '-KDn', hoja: { extension: 'corto' }, ahora: aLas(1, 15) }), { final: true }, '429');
    negativa(r.js.final && r.js.final.ok === false, 'sin banco que responda (Corto, fuera de su alcance), el 429 deja la hoja sin mensaje: el respaldo es lo que lo evita');
  }
}

// ── E · EL INTERRUPTOR ─────────────────────────────────────────────────
console.log('\nE · el interruptor (CONVAU_EJEMPLOS=apagado) y la v459');
function matrizEn(raiz, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--matriz', raiz], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').map(l => JSON.parse(l)) };
}
// Lo que el encendido arrastra fuera del cobro: la palanca de los ejemplos.
function sinPalancaEj(body) {
  const j = JSON.parse(body);
  const quitar = a => (Array.isArray(a) ? a.filter(x => !(typeof x === 'string' && x.startsWith('angel-ej:'))) : a);
  if (Array.isArray(j.palancas)) j.palancas = quitar(j.palancas);
  for (const [k, v] of Object.entries(j.memoriaEscrita || {})) {
    if (k.startsWith('iaPalancas:') && typeof v === 'string') { try { j.memoriaEscrita[k] = JSON.stringify(JSON.parse(v).map(quitar)); } catch (e) { /* tal cual */ } }
  }
  if (typeof j.diagnostico === 'string') j.diagnostico = j.diagnostico.replace(/,? ?angel-ej:[^,\n]*/g, '');
  return JSON.stringify(j);
}
{
  const apa = matrizEn(RAIZ, { CONVAU_EJEMPLOS: 'apagado' });
  const enc = matrizEn(RAIZ, { CONVAU_EJEMPLOS: '' });
  if (apa.error || enc.error) mal('no se pudo correr la matriz: ' + (apa.error || enc.error));
  else {
    ok(apa.filas.every(f => !/Así se les escribe|"forma":"angel"/.test(f.body) && !(JSON.parse(f.body).palancas || []).some(x => /^angel-ej:/.test(x))), `apagado: nada sale con la forma nueva (ni el cobro ni el recado) ni escribe su palanca (${apa.filas.length} casos)`);
    ok(apa.filas.some(f => f.cobro && /"modelo":"banco"/.test(f.body)) && apa.filas.filter(f => /BANCO · p\d\d/.test(f.body)).length >= 3, 'apagado: el banco va primero, sin modelo (y solo_prompt dice «BANCO · id»), como en la v459');
    ok(apa.filas.filter(f => f.recado).length >= 4 && apa.filas.filter(f => f.recado).every(f => /"modelo":"banco-recado"/.test(f.body) && !/"respaldo"/.test(f.body)), 'apagado: el recado sale del banco de recados primero, sin modelo, como en la v459');
    if (E.IA_CON_EJEMPLOS) {
      // (El modelo de la matriz escribe un texto fijo que la forma nueva no deja pasar: donde hay banco, sale de respaldo con su motivo.)
      const sinMotivo = enc.filas.filter(f => (f.cobro && /"modelo":"banco"/.test(f.body) && !(JSON.parse(f.body).final || {}).banco?.respaldo)
                                           || (f.recado && /"modelo":"banco-recado"/.test(f.body) && !(JSON.parse(f.body).final || {}).recado?.respaldo)).map(f => f.id);
      ok(enc.filas.some(f => /"respaldo"/.test(f.body)) && enc.filas.some(f => f.recado && /"modelo":"banco-recado"/.test(f.body)) && !sinMotivo.length,
        'encendido: ningún cobro ni recado sale del banco sin un motivo de respaldo (aquí, la revisión que no pasa)', sinMotivo.join(' '));
      const frena = enc.filas.findIndex(f => f.recado && /redactado, sin plantilla/.test(f.body));
      ok(frena >= 0 && /"modelo":"banco-recado"/.test(apa.filas[frena].body), 'encendido: el cierre que escribió el modelo (en el historial de ese teléfono) frena el recado; apagado, como la v459, no lo ve');
      const dif = enc.filas.filter((f, i) => !f.cobro && !f.recado && sinPalancaEj(f.body) !== sinPalancaEj(apa.filas[i].body)).map(f => f.id);
      ok(dif.length === 0, `fuera del cobro y del recado («Saber qué pasó», notificación, comprobante, líneas): encendido = apagado byte por byte (${enc.filas.filter(f => !f.cobro && !f.recado).length} casos), salvo la palanca «angel-ej:» arrastrada`, dif.join(' '));
    }
    if (sinHistoria) console.log('  · apagado = v459 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
    else {
      let base = '';
      try {
        const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '--diff-filter=A', '--', 'netlify/lib/ejemplos-angel.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
        base = agrego ? agrego + '^' : 'HEAD';
        const dir = mkdtempSync(join(tmpdir(), 'v459-'));
        execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${base}" netlify www | tar -x -C "${dir}"`]);
        const v459 = matrizEn(dir, {});
        rmSync(dir, { recursive: true, force: true });
        // (v466 · Contra la v459, con su pago y sin la zona también apagado: CONVAU_REQUERIDO.)
        const apaH = matrizEn(RAIZ, { CONVAU_EJEMPLOS: 'apagado', CONVAU_REQUERIDO: 'apagado' });
        if (v459.error || apaH.error) mal('no se pudo correr la matriz en la v459: ' + (v459.error || apaH.error));
        else {
          const dif = apaH.filas.filter((f, i) => f.body !== v459.filas[i].body).map(f => f.id);
          ok(dif.length === 0 && v459.filas.length === apaH.filas.length, `apagado = la v459 (${base}) byte por byte en los ${apaH.filas.length} casos (solo_prompt, modo final y la llamada de siempre)`, dif.join(' '));
        }
      } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = v459'); }
    }
  }
}

// ── F · LAS CIFRAS ─────────────────────────────────────────────────────
console.log('\nF · la cuenta como la escribe Angel, con numCliente con y sin guiones');
{
  const fallas = [];
  for (const num of ['01-01-09300-1774740', '0101093001774740', '#01-01-09300-1774740', '01 01 09300 1774740']) {
    const e = entradaCon({}, { numCliente: num });
    const pr = conEjemplos(e);
    const t = obedienteDe(pr.systemPrompt);
    const gr = revisar(t, e, pr.gestor);
    if (!gr.ok || !t.includes('#01-01-09300-1774740')) fallas.push(num + ': ' + criticos(gr));
    // Negativa: sin los grupos de la cuenta en cifrasExtra.
    const sinGrupos = { ...pr.gestor, cifrasExtra: [] };
    const gr2 = revisar(t, e, sinGrupos);
    if (num === '0101093001774740' && !gr2.criticos.some(r => r.id === 'cifras')) fallas.push('negativa: sin los grupos, «#01-01-09300-1774740» no salió como cifra no dada');
  }
  ok(!fallas.length, 'con y sin guiones (y con «#» o espacios), «*#01-01-09300-1774740*» pasa vCifras; sin los grupos en cifrasExtra, con numCliente sin guiones, sale crítico (negativa)', fallas.join(' | '));
}

// ═════════════════════════════════════════════════════════════════
// v460 (fase 2) · EL RECADO A UNA REFERENCIA
// ═════════════════════════════════════════════════════════════════
// El modelo escribe el recado guiado por 3 o 4 de los 31 del banco de
// recados (planDelRecado → promptRecadoAngel) y el recado del banco queda de
// respaldo; los frenos van antes de todo y ven también lo que escribió el modelo.
// (REF0, CLI_R y crudoRecado van arriba, con el crudo: A también los usa.)
/** El crudo de «Un número libre → Cobrar» con «¿Quién es?» = Referencia (sin nombre de la referencia). */
function crudoLibreRef({ nombre, tel, detalle = '', extension = 'normal', gestor = 'Angel Ubaldo', ahora, store = {} }) {
  const t10 = String(tel).replace(/\D/g, '').slice(-10);
  return { v: 1, tipo: 'libre', gestor: { nombre: gestor, telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey', ahora },
           memoria: Object.fromEntries([`iaPrevMsg:dir:${t10}:directo`, `iaHistorial:tel:${t10}`, 'iaPalancas:recado', 'iaVar:recado', `iaContacto:tel:${t10}`].map(k => [k, store[k] ?? null])),
           hoja: { nombre, telefono: tel, detalle, lineas: '', monto: '', dias: '', cuenta: '', oferta: '', escena: 'visita', resultado: 'hoy', presion: 'media',
                   relacion: 'referencia', solucion: 'auto', extension }, build: 'ejemplos-angel' };
}
// «Se mandó»: el turno del gestor en el historial del teléfono de la referencia.
function mandarRef(store, tel, texto, fecha) {
  const k = 'iaHistorial:tel:' + String(tel).replace(/\D/g, '').slice(-10);
  const t = store[k] ? JSON.parse(store[k]) : [];
  t.push({ quien: 'gestor', texto: String(texto).slice(0, 600), fecha });
  store[k] = JSON.stringify(t);
}
const PR_ = id => RB.PLANTILLAS_RECADO.find(p => p.id === id) || {};
// El revisor del prompt del recado: cuántos, del modo, con nombres de ejemplo,
// sin lo que se quitó y con las reglas de Angel después de los ejemplos.
function revisarPromptRecado(js, { n, modo, franja = 'tarde', reales = ['Karla', 'Alvarez', 'Andrea', 'Lucas', 'Ruiz'], sinNombreRef = false }) {
  const g = js.gestor || {};
  const sys = String(js.systemPrompt || '');
  const ej = ejemplosDe(sys);
  const f = [];
  if (g.v !== 3 || g.forma !== 'recado' || !Array.isArray(g.ejemplos)) f.push(`no es el recado con ejemplos (v ${g.v}, ${g.forma})`);
  const ids = g.ejemplos || [];
  if (ej.length !== n || ids.length !== n || new Set(ids).size !== n || new Set(ej).size !== n) f.push(`${ej.length} ejemplos (se piden ${n}): ${JSON.stringify(ids)}`);
  if (ids.some(id => PR_(id).modo !== modo)) f.push('de otro modo: ' + ids.join(' '));
  if (sinNombreRef && ids.some(id => PR_(id).requiere_nombre_ref)) f.push('sin nombre de la referencia y uno que lo requiere: ' + ids.join(' '));
  if (franja === 'noche' && ids.some(id => PR_(id).sin_noche)) f.push('de noche, uno que no va de noche: ' + ids.join(' '));
  if (ids.includes('c02')) f.push('c02 («sé que…») de ejemplo');
  if ((g.fijas || []).length || g.cierre || g.clave) f.push('con fijas, cierre o clave');
  const sal = { manana: /buenos días/i, tarde: /buenas tardes/i, noche: /buenas noches/i }[franja];
  for (const t of ej) {
    if (reales.some(w => new RegExp(`(?<![\\p{L}])${w}(?![\\p{L}])`, 'iu').test(t))) f.push('un ejemplo con un nombre de verdad: ' + t.slice(0, 70));
    if (!sal.test(t)) f.push('un ejemplo sin el saludo de ' + franja);
    if (!/Que tenga [^.]+\.$/.test(t)) f.push('un ejemplo sin la despedida');
    if (/[{}!¡]/.test(t)) f.push('hueco o «!» en un ejemplo');
  }
  // (Tampoco lo que la revisión del texto prohíbe: el modelo lo copiaría.)
  const sobra = [/le escribo otra vez/i, /esa persona/i, /no se preocupe/i, /no hay problema/i, /letra por letra|se copia tal cual/i, /## Ángulo/, /## El mensaje, en este orden/, /[!¡]/, /## Lo que ya pasó con este recado/,
                 /\b(?:lo|la) (?:conoce|busco|localizo)\b|\blocalizarl[ao]\b/i, /no hace falta que me responda/i].filter(rx => rx.test(sys));
  if (sobra.length) f.push('sobra: ' + sobra.map(String).join(' '));
  const iEj = sys.lastIndexOf('\nEjemplo ');
  // (r3: con el verbo de la guía: busque, escriba o marque.)
  if (modo !== 'cierre' && !(sys.slice(iEj).search(/Pides una sola cosa: que le avise que te (?:busque|escriba|marque) por este mismo número\. No le pidas otro dato/) > 0)) f.push('la petición no va después de los ejemplos');
  if ((modo === 'favor' || modo === 'telefono-muerto') && !(sys.indexOf('Dile que su número te aparece como referencia de', iEj) > iEj)) f.push('«referencia» no va después de los ejemplos');
  if (!(sys.indexOf('La despedida va al final, en su propia oración y con punto: «Que tenga', iEj) > iEj)) f.push('la despedida no va después de los ejemplos');
  if (!/Escribe uno NUEVO para esta persona con su misma manera y su misma idea; no copies ninguno ni sus frases largas\./.test(sys)) f.push('sin «Escribe uno NUEVO…»');
  const pals = js.palancas || [];
  if (pals.filter(x => x.startsWith('recado:')).length !== n || pals.filter(x => x.startsWith('recado-ya:')).length !== 1) f.push('palancas: ' + JSON.stringify(pals));
  if (!js.respaldo || !/^[ftqc]\d\d$/.test(js.respaldo.id)) f.push('sin respaldo.id');
  else if (js.respaldo.id !== 'c02' && ids[0] !== js.respaldo.id) f.push(`la guía (el respaldo, ${js.respaldo.id}) no va primero: ${ids.join(' ')}`);
  return f;
}

// ── G · EL PROMPT DEL RECADO ───────────────────────────────────────────
if (E.IA_CON_EJEMPLOS) {
  console.log('\nG · el recado: el prompt con 3 o 4 recados del banco del mismo modo, con nombres de ejemplo');
  const casosG = [
    ['favor, Normal, con nombre', {}, 4, 'favor', 'tarde', 15],
    ['favor, Detallado', { extension: 'detallado' }, 4, 'favor', 'tarde', 16],
    ['favor, Corto, sin nombre de la referencia', { extension: 'corto', refNombre: 'Referencia sin nombre' }, 3, 'favor', 'tarde', 15, true],
    ['favor, de noche', {}, 4, 'favor', 'noche', 20],
    ['favor, en la mañana', {}, 4, 'favor', 'manana', 9],
    ['teléfono muerto', { refContexto: 'su numero esta fuera de servicio' }, 3, 'telefono-muerto', 'tarde', 15],
    ['quedó de avisarle', { refContexto: 'quedo de avisarle' }, 3, 'quedo-de-avisarle', 'tarde', 15],
    ['cierre', { refContexto: 'dice que no lo conoce' }, 3, 'cierre', 'tarde', 15],
    ['cierre, Corto', { refContexto: 'no sabe quien es', extension: 'corto' }, 3, 'cierre', 'tarde', 17],
  ];
  const fallasG = [];
  for (const [nom, hoja, n, modo, franja, hora, sinNombreRef] of casosG) {
    const r = await pedir(crudoRecado({ hoja, ahora: aLas(1, hora) }), { solo_prompt: true });
    const f = revisarPromptRecado(r.js, { n, modo, franja, sinNombreRef });
    if (/Corto/.test(nom) && !/Breve: de 3 a 5 oraciones/.test(r.js.systemPrompt)) f.push('sin «Breve»');
    if (!/Corto/.test(nom) && /Breve: de 3 a 5 oraciones/.test(r.js.systemPrompt)) f.push('«Breve» sin pedirlo');
    if (r.llamadas) f.push(r.llamadas + ' llamadas en solo_prompt');
    if (f.length) fallasG.push(nom + ': ' + f.join(', '));
  }
  ok(!fallasG.length, `${casosG.length} recados: 4 ejemplos en favor Normal y Detallado, 3 en Corto y en teléfono muerto, quedó de avisarle y cierre; del modo, la guía (el respaldo) primero, con nombres de ejemplo y el saludo de la franja (de noche sin los que no van de noche); sin fijas, «le escribo otra vez», «esa persona», «no se preocupe», ángulos ni «!»; las reglas de Angel después de los ejemplos; palancas «recado:» por ejemplo y «recado-ya:»`, fallasG.slice(0, 3).join(' | '));
  {
    // Negativas del revisor: dos ejemplos en lugar de cuatro, y uno con los nombres de verdad.
    const js = (await pedir(crudoRecado(), { solo_prompt: true })).js;
    const ej = ejemplosDe(js.systemPrompt);
    const quitado = { ...js, systemPrompt: js.systemPrompt.replace(/\n\nEjemplo 3:\n.+/, '').replace(/\n\nEjemplo 4:\n.+/, ''), gestor: { ...js.gestor, ejemplos: js.gestor.ejemplos.slice(0, 2) } };
    const conReales = { ...js, systemPrompt: js.systemPrompt.replace(ej[0], js.gestor && RB.renderRecado(PR_(js.gestor.ejemplos[0]), { franja: 'tarde', tnRef: 'señorita Andrea', cli: 'la señorita Karla Alvarez', yo: 'Angel Ubaldo', yoPila: 'Angel' })) };
    negativa(revisarPromptRecado(quitado, { n: 4, modo: 'favor' }).length > 0 && revisarPromptRecado(conReales, { n: 4, modo: 'favor' }).length > 0,
      'el revisor caza dos ejemplos en lugar de cuatro y un ejemplo con los nombres de verdad');
  }
  {
    // Con el gestor García: sus ejemplos dicen García, nunca «Angel».
    const js = (await pedir(crudoRecado({ gestor: 'García' }), { solo_prompt: true })).js;
    const ej = ejemplosDe(js.systemPrompt);
    ok(ej.length === 4 && ej.every(t => /García/.test(t) && !/[AÁ]ngel/.test(t)) && /Eres García, de Banco Azteca/.test(js.systemPrompt), 'con el gestor García: los ejemplos se presentan como García, nunca «Angel»');
    // La nota del recado nunca entra (el modo ya la leyó).
    const jn = (await pedir(crudoRecado({ hoja: { refContexto: 'es su hermana, vive con ella en la colonia Mainero, debe 3 pagos' } }), { solo_prompt: true })).js;
    ok(jn.gestor && jn.gestor.forma === 'recado' && !/hermana|Mainero|debe|pagos/i.test(jn.systemPrompt.replace(/## No digas[\s\S]*$/, '').replace(/## Lo que esta persona NO puede saber\n[^\n]+\n/, '')),
      'la nota del recado («es su hermana, vive… en la Mainero, debe 3 pagos») no entra al prompt');
    // «Un número libre»: sin nombre de la referencia.
    const jl = (await pedir(crudoLibreRef({ nombre: 'Sr. Juan Perez', tel: '8347771122', ahora: aLas(1, 15) }), { solo_prompt: true })).js;
    const fl = revisarPromptRecado(jl, { n: 4, modo: 'favor', sinNombreRef: true, reales: ['Juan', 'Perez'] });
    ok(!fl.length && /la saludas sin nombre ni trato/.test(jl.systemPrompt) && /«el señor Juan Perez»/.test(jl.systemPrompt), '«Un número libre → Cobrar» con Referencia: 4 ejemplos sin nombre de la referencia y el cliente sin el «Sr.» tecleado', fl.join(', '));
  }
  {
    // c02 («sé que…») nunca de ejemplo, en 20 cierres; sigue en el banco.
    const vistos = [];
    for (let i = 0; i < 20; i++) {
      const js = (await pedir(crudoRecado({ hoja: { refContexto: 'dice que no lo conoce', refTel: '84300011' + String(i).padStart(2, '0'), extension: i % 3 ? 'normal' : 'corto' }, ahora: aLas(1 + (i % 5), 10 + (i % 8)) }), { solo_prompt: true })).js;
      vistos.push(...(js.gestor.ejemplos || []));
    }
    ok(vistos.length >= 60 && !vistos.includes('c02'), `c02 («sé que no es algo que le corresponda») nunca de ejemplo en 20 cierres (${vistos.length} ejemplos)`);
    const c02 = RB.renderRecado(PR_('c02'), { franja: 'tarde', tnRef: 'señorita Paola', cli: 'la señorita Diana Garza', yo: 'Angel Ubaldo', yoPila: 'Angel' });
    negativa(!RB.ejemploRecadoSirve(c02) && RB.verificarRecado(c02, { franja: 'tarde', tnRef: 'señorita Paola', cli: 'la señorita Diana Garza', yo: 'Angel Ubaldo', yoPila: 'Angel' }).length === 0,
      'c02 pasa la revisión del banco pero no la del modelo («sé que…»): por eso no se enseña');
  }
}

// ── H · LA ROTACIÓN DEL RECADO ─────────────────────────────────────────
if (E.IA_CON_EJEMPLOS) {
  console.log('\nH · el recado: regenerar trae otros, dos referencias del mismo cliente, 40 referencias repartidas');
  {
    const st = {};
    const a = await pedir(crudoRecado({ store: st, ahora: aLas(2, 15) }));
    guardar(st, a.js);
    const b = await pedir(crudoRecado({ store: st, ahora: aLas(2, 15) + 3 * 60e3 }));
    guardar(st, b.js);
    const c = await pedir(crudoRecado({ store: st, ahora: aLas(2, 15) + 6 * 60e3 }));
    const ia = a.js.gestor.ejemplos, ib = b.js.gestor.ejemplos, ic = c.js.gestor.ejemplos;
    ok(ia.every(id => !ib.includes(id)) && a.js.final.texto !== b.js.final.texto && ic[0] !== ia[0] && ic[0] !== ib[0],
      '«Generar otra vez» (sin mandar): otros ejemplos y otro texto; la tercera, otra guía', `${ia.join(' ')} → ${ib.join(' ')} → ${ic.join(' ')}`);
  }
  {
    // Dos referencias del mismo cliente el mismo día (la primera se mandó).
    const st = {};
    const a = await pedir(crudoRecado({ store: st, ahora: aLas(3, 10), hoja: { refTel: '8341110001' } }));
    guardar(st, a.js);
    mandarRef(st, '8341110001', a.js.final.texto, aLas(3, 10) + 60e3);
    const b = await pedir(crudoRecado({ store: st, ahora: aLas(3, 11), hoja: { refTel: '8341110002', refNombre: 'Pedro Gomez' } }));
    ok(a.js.gestor.ejemplos[0] !== b.js.gestor.ejemplos[0], 'dos referencias del mismo cliente el mismo día: guías distintas', a.js.gestor.ejemplos[0] + ' / ' + b.js.gestor.ejemplos[0]);
  }
  {
    // 40 referencias el mismo día con la bolsa del recado compartida (la de todos).
    const comun = {};
    const veces = {}, guias = {};
    const NOMBRES = ['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA', 'TORRES REYNA JUAN MANUEL', 'MARIA GUADALUPE TORRES LUNA', 'PEDRO SALAS GARZA'];
    const REFS = ['ANDREA ALVAREZ LUCAS', 'Referencia sin nombre', 'Pedro Gomez', 'ROSA MARIA DELGADO', ''];
    let prompts = 0;
    for (let i = 0; i < 40; i++) {
      const cliente = clienteDe(NOMBRES[i % 5], '01-01-0936' + String(i).padStart(2, '0') + '-170941' + (i % 10), '83411122' + String(i).padStart(2, '0'));
      const st = { 'iaPalancas:recado': comun['iaPalancas:recado'], 'iaVar:recado': comun['iaVar:recado'] };
      const r = await pedir(crudoRecado({ cliente, store: st, clave: '-KH' + i, ahora: aLas(4, 9) + i * 11 * 60e3, hoja: { refTel: '84' + String(20000000 + i * 7919).slice(-8), refNombre: REFS[(i >> 1) % 5] } }));
      for (const k of ['iaPalancas:recado', 'iaVar:recado']) if (r.js.memoriaEscrita && r.js.memoriaEscrita[k]) comun[k] = r.js.memoriaEscrita[k];
      const ids = (r.js.gestor && r.js.gestor.ejemplos) || [];
      if (ids.length) prompts++;
      for (const id of ids) veces[id] = (veces[id] || 0) + 1;
      if (ids[0]) guias[ids[0]] = (guias[ids[0]] || 0) + 1;
    }
    const max = Math.max(...Object.values(veces));
    const maxG = Math.max(...Object.values(guias));
    ok(prompts === 40 && max <= 0.5 * prompts && Object.keys(guias).length >= 8 && maxG <= 8,
      `40 referencias del mismo día: ningún recado en más de la mitad de los prompts (el que más, ${max} de ${prompts}) y la guía repartida (${Object.keys(guias).length} distintas, la que más ${maxG} veces)`, JSON.stringify(veces) + ' ' + JSON.stringify(guias));
    const nombres = /Andrea|Karla|Alvarez|Humberto|Salas|Delgado|Gomez/.test(comun['iaVar:recado'] || '');
    ok(!nombres, 'los nombres de la referencia y del cliente fuera de la memoria de variedad de todos los recados');
    // Negativa: los acompañantes escogidos repitiendo elegirRecado (el primer
    // diseño: elegirRecado solo cuenta la guía) dejan uno pegado en muchos
    // prompts, con las mismas 40 referencias.
    const pegado = {};
    let palsN = [];
    for (let i = 0; i < 40; i++) {
      const entrada = { tipo: 'cobranza', cliente: { nombre: NOMBRES[i % 5], numCliente: 'c' + i }, memoria: { palancasGastadas: palsN },
                        opciones: { variante: 'ficha', relacion: 'referencia', nombreRef: REFS[(i >> 1) % 5], nombreGestor: 'Angel Ubaldo', etapa: 'visita', extension: 'normal' } };
      const ahora = new Date(aLas(4, 9) + i * 11 * 60e3);
      const d = RB.planDelRecado(entrada, { ahora }).d, f = P.ahoraLocal(ahora);
      const refCode = RB.codigoRef('ref:' + i), cliCode = RB.codigoCli('c' + i);
      const m = RB.memoriaDelRecado(entrada, null, ahora.getTime(), { ref10: '', refCode, cliCode, nomCode: '', yoNombres: [d.yo, d.yoPila] });
      let cand = RB.grupoDeRecado({ modo: 'favor', largo: 'normal', d }).candidatas.slice();
      const ids = [];
      let estado = null;
      while (ids.length < 4 && cand.length) {
        const el = RB.elegirRecado({ candidatas: cand, m, semilla: 'ref:' + i, fecha: f.fecha, modo: 'favor', largo: 'normal', refCode, cliCode, ahoraMs: ahora.getTime(), yoNombres: [d.yo, d.yoPila], nombres: [d.cli, d.tnRef].filter(Boolean) });
        if (!estado) estado = el.estado;
        ids.push(el.id); cand = cand.filter(x => x.p.id !== el.id);
      }
      for (const id of ids) pegado[id] = (pegado[id] || 0) + 1;
      palsN = [...palsN.filter(x => !x.startsWith('recado-ya:')).slice(-6), ...ids.map(id => 'recado:' + id), 'recado-ya:' + RB.escribirEstado(estado)];
    }
    negativa(Math.max(...Object.values(pegado)) > 0.5 * 40, `con elegirRecado repetido para los acompañantes, uno sale en más de la mitad de los prompts (${JSON.stringify(pegado)})`);
  }
}

// ── I · LA REVISIÓN DEL RECADO DEL MODELO ─────────────────────────────
console.log('\nI · el recado: la revisión del texto del modelo (las reglas de verificarRecado y las de Angel)');
const entradaRecado = ({ cliente = 'KARLA ALVAREZ RUIZ', nombreRef = 'ANDREA ALVAREZ LUCAS', yo = 'Angel Ubaldo', variante = 'ficha', nota = '', extension = 'normal' } = {}) =>
  ({ tipo: 'cobranza', cliente: { nombre: cliente, numCliente: variante === 'ficha' ? '01-01-09300-1774740' : '' }, memoria: {},
     opciones: { variante, relacion: 'referencia', nombreRef: variante === 'ficha' ? nombreRef : '', notaRecado: nota, nombreGestor: yo, etapa: 'visita', objetivo: 'hoy', tono: 'media', extension, telefono: '8341112233', ...(variante === 'libre' ? { nombre: cliente } : {}) } });
const franjaDe = h => (h < 12 ? 'manana' : h < 19 ? 'tarde' : 'noche');
function datosDeVerdad(e, hora) {
  const ahora = new Date(Date.UTC(2026, 9, 6, hora + 6, 30));
  const c = P.casoGestorIA(e, { ahora });
  const yo = e.opciones.nombreGestor;
  return { franja: franjaDe(hora), tnRef: e.opciones.variante === 'ficha' ? RB.nombreRefParaSaludo(e.opciones.nombreRef).tnRef : '', cli: RB.clienteAnteTercero(c).cli, yo, yoPila: P.nombreParaSaludarIA(yo) || yo };
}
const gestorRecado = (d, modo, largo, nombreRef, textosEjemplo = [], deEjemplo = ['el señor Rogelio Castillo', 'señorita Paola', 'la señorita Diana Garza']) =>
  ({ v: 3, forma: 'recado', angulo: 'ejemplos', fijas: [], cierre: '', clave: '', claveFlags: '', claveTxt: '', tipo: 'normal', preguntas: true, lista: 'recado',
     ...RB.revisionRecadoIA({ d, modo, largo, nombreRef, deEjemplo }), textosEjemplo, ejemplos: [], modoRecado: modo, largoRecado: largo, montoEnTexto: 0, cifrasExtra: [] });
const revisarR = (texto, e, gestor) => G.validarSalidaIA(texto, opcionesDe(e, gestor));
{
  // Los 30 que se enseñan (sin c02), escritos con los datos de verdad (lo que
  // hace un modelo que reescribe un ejemplo), pasan la revisión del modelo en
  // toda la matriz; c02 y los nombres que el guardarraíl lee como tuteo, no.
  const refs = ['ANDREA ALVAREZ LUCAS', 'Pedro Gomez', 'Referencia sin nombre', 'Guadalupe Rios Leal', 'JUANA PEREZ (hermana) 8341234567'];
  const clientes = ['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA', 'TORRES REYNA JUAN MANUEL', 'JUAN DE LA CRUZ PEREZ', 'ELIDIA ALVAREZ (VIVE CON SU MAMA)', 'MA. DEL CARMEN RUIZ'];
  const fallas = [];
  let n = 0;
  for (const nombreRef of refs) for (const cliente of clientes) for (const yo of ['Angel Ubaldo', 'García']) for (const hora of [9, 16, 20]) for (const variante of ['ficha', 'libre']) {
    if (variante === 'libre' && nombreRef !== refs[0]) continue;
    const e = entradaRecado({ cliente, nombreRef, yo, variante });
    const d = datosDeVerdad(e, hora);
    for (const p of RB.PLANTILLAS_RECADO) {
      if (p.id === 'c02' || (p.requiere_nombre_ref && !d.tnRef) || (p.sin_noche && d.franja === 'noche')) continue;
      const t = RB.renderRecado(p, d);
      const gr = revisarR(t, e, gestorRecado(d, p.modo, p.largo, e.opciones.nombreRef));
      n++;
      if (!gr.ok) fallas.push(`${p.id} ${variante} ${cliente} / ${nombreRef} / ${yo} ${hora}h: ${criticos(gr).slice(0, 200)}`);
    }
  }
  ok(!fallas.length && n > 3000, `los 30 recados que se enseñan, escritos con los datos de verdad, pasan la revisión del modelo (${n}: 5 referencias × 6 clientes × 2 gestores × mañana, tarde y noche × ficha y número libre)`, fallas.slice(0, 3).join(' | '));
}
const D_R = { franja: 'tarde', tnRef: 'señorita Andrea', cli: 'la señorita Karla Alvarez', yo: 'Angel Ubaldo', yoPila: 'Angel' };
const E_R = entradaRecado({ yo: 'Angel Ubaldo' });
{
  const base = RB.renderRecado(PR_('f01'), D_R);
  const gF = gestorRecado(D_R, 'favor', 'normal', 'ANDREA ALVAREZ LUCAS');
  ok(revisarR(base, E_R, gF).ok, 'el favor de base (f01 con los datos de verdad) pasa', criticos(revisarR(base, E_R, gF)));
  const cierre = RB.renderRecado(PR_('c01'), D_R);
  const gC = gestorRecado(D_R, 'cierre', 'normal', 'ANDREA ALVAREZ LUCAS');
  const quedo = RB.renderRecado(PR_('q01'), D_R);
  const gQ = gestorRecado(D_R, 'quedo-de-avisarle', 'normal', 'ANDREA ALVAREZ LUCAS');
  ok(revisarR(cierre, E_R, gC).ok && revisarR(quedo, E_R, gQ).ok, 'el cierre (c01) y el «quedó de avisarle» (q01) de base pasan en su modo');
  // La copia de un ejemplo que vio: r3, crítico por el calco (y el aviso).
  const ejF04 = RB.renderRecado(PR_('f04'), { ...D_R, tnRef: 'señorita Paola', cli: 'la señorita Diana Garza' });
  const copia = RB.renderRecado(PR_('f04'), D_R);
  const gCopia = gestorRecado(D_R, 'favor', 'normal', 'ANDREA ALVAREZ LUCAS', [ejF04]);
  const grC = revisarR(copia, E_R, gCopia);
  ok(!grC.ok && soloCalco(grC) && grC.avisos.some(a => a.id === 'gestor_copia'), 'copiar un ejemplo que vio (f04) con los nombres de esta persona: crítico por el calco, con el aviso de copia', criticos(grC) + ' · ' + grC.avisos.map(a => a.id).join(','));
  const grNo = revisarR(base, E_R, gCopia);
  ok(grNo.ok && !grNo.avisos.some(a => a.id === 'gestor_copia'), 'uno que no vio (f01) no da el aviso de copia');
  const antes = (t, x) => t.replace(/ Que tenga /, ' ' + x + ' Que tenga ');
  const gG = gestorRecado({ ...D_R, yo: 'García', yoPila: 'García' }, 'favor', 'normal', 'ANDREA ALVAREZ LUCAS');
  const baseG = RB.renderRecado(PR_('f01'), { ...D_R, yo: 'García', yoPila: 'García' });
  const plantados = [
    ['«y si no, no se preocupe»', base.replace('número? ', 'número? Y si no, no se preocupe. '), gF],
    ['«no pasa nada»', antes(base, 'Si no puede, no pasa nada.'), gF],
    ['«no hace falta que me responda»', antes(base, 'No hace falta que me responda.'), gF],
    ['«si no tiene manera»', antes(base, 'Si no tiene manera, está bien.'), gF],
    // (r3: a la señorita Karla, «localizarla» es correcto; «localizarlo», no.)
    ['«localizarlo» a la señorita Karla', antes(base, 'Quería localizarlo hoy.'), gF],
    ['«con él» a la señorita Karla', antes(base, 'No he podido hablar con él.'), gF],
    ['los apellidos de la referencia («Lucas»)', base.replace('señorita Andrea.', 'señorita Andrea Lucas.'), gF],
    ['«Andrea» sin su trato', base.replace('señorita Andrea', 'Andrea'), gF],
    ['«Que tenga una excelente tarde!»', base.replace(/\.$/, '!'), gF],
    ['«esa persona»', base.replace('a la señorita Karla Alvarez', 'a esa persona'), gF],
    ['el cliente con otro nombre («la señorita Karla Ruiz»)', base.replace('la señorita Karla Alvarez', 'la señorita Karla Ruiz'), gF],
    ['un cierre que pide algo', cierre.replace(/ Que tenga /, ' ¿Le podría avisar a la señorita Karla Alvarez que me busque por este mismo número? Que tenga '), gC],
    ['un favor sin «referencia»', base.replace(/ Se lo pregunto[^.]+\./, ''), gF],
    ['un favor con la frase del cierre', antes(base, 'Ya no le escribiré por este motivo.'), gF],
    ['un favor que dice que se ofreció', antes(base, 'Gracias por ofrecerse; usted se ofreció a avisarle.'), gF],
    ['una cifra (un teléfono)', antes(base, 'Mi número es 8341234567.'), gF],
    ['«dónde puedo encontrarle»', antes(base, '¿Sabe dónde puedo encontrarle?'), gF],
    ['«Angel» siendo García', antes(baseG, 'Angel le manda saludos.'), gG],
    ['un nombre de los ejemplos («Rogelio Castillo»)', base.replace('la señorita Karla Alvarez', 'la señorita Karla Alvarez y al señor Rogelio Castillo'), gF],
    ['el saludo de otra hora', base.replace('buenas tardes', 'buenos días'), gF],
    ['la despedida de otra hora', base.replace(/Que tenga [^.]+\.$/, 'Que tenga un excelente día.'), gF],
    ['sin presentarse', base.replace(/Le escribe Angel Ubaldo, de Banco Azteca\. /, ''), gF],
    ['sin despedida', base.replace(/ Que tenga [^.]+\.$/, ''), gF],
    ['la despedida pegada («…, que tenga…»)', base.replace(/\. Que tenga /, ', que tenga '), gF],
    ['«Controla»', base.replace('Banco Azteca', 'Controla Mx'), gF],
    ['«gestor de cobranza»', base.replace('de Banco Azteca', 'gestor de cobranza de Banco Azteca'), gF],
    ['«sé que…» (c02)', RB.renderRecado(PR_('c02'), D_R), gC],
    ['un recado de 800 caracteres', antes(base, 'Le cuento que he intentado muchas veces comunicarme por varios medios distintos durante toda la semana. '.repeat(5)), gF],
    ['«señora» que no es de nadie', antes(base, 'Gracias, señora.'), gF],
    ['un hueco suelto («{cli}»)', antes(base, 'Le aviso a {cli}.'), gF],
    ['«a el» sin contraer', antes(base, 'Le dejo el recado a el hijo de su vecina.'), gF],
    ['«..»', base.replace('número? ', 'número?.. '), gF],
  ];
  for (const [nom, texto, g] of plantados) {
    const e = g === gG ? entradaRecado({ yo: 'García' }) : E_R;
    const gr = revisarR(texto, e, g);
    negativa(!gr.ok && gr.criticos.length > 0, nom + ' → crítico', gr.ok ? 'pasó: ' + texto.slice(0, 120) : criticos(gr).slice(0, 140));
  }
}
{
  // r2 · Lo que encontraron los revisores en la revisión del recado del modelo.
  const base = RB.renderRecado(PR_('f01'), D_R);
  const gF = gestorRecado(D_R, 'favor', 'normal', 'ANDREA ALVAREZ LUCAS');
  const antes = (t, x) => t.replace(/ Que tenga /, ' ' + x + ' Que tenga ');
  const critR = (t, g = gF, e = E_R) => { const gr = revisarR(t, e, g); return gr.ok ? '' : criticos(gr).slice(0, 160); };
  const plantados = [
    // Lo que deja ver el crédito (raíces: vRecado ve palabras exactas).
    ...['Es por lo de sus abonos.', 'Es por sus créditos.', 'Es sobre unos préstamos.', 'Me quedó a deber algo.', 'Se le venció algo.', 'Es por su tarjeta.', 'Es por su compra en Elektra.',
        'Tiene una cuenta con nosotros.', 'Es un tema de dinero.', 'Es un compromiso con el banco.', 'Le escribo de cobranzas.', 'Todavía no me pagó.'].map(x => ['revela el crédito: «' + x + '»', antes(base, x)]),
    ['revela el crédito: «gestor de Banco Azteca»', base.replace('Ubaldo, de Banco Azteca', 'Ubaldo, gestor de Banco Azteca')],
    // La salida que Angel no quiere.
    ...['En caso de que no pueda, gracias de todos modos.', 'Sin compromiso.', 'Si no tiene contacto con la señorita Karla Alvarez, lo entiendo.', 'Si se le complica, igual le agradezco.', 'Y si no, igual gracias.'].map(x => ['salida: «' + x + '»', antes(base, x)]),
    // «No hace falta que me responda», con otras palabras.
    ...['No tiene por qué contestarme.', 'Sin necesidad de responderme.', 'No se moleste en responder.', 'Si gusta, puede ignorar este mensaje.'].map(x => ['«no hace falta que me responda»: «' + x + '»', antes(base, x)]),
    // Una sola petición: nada más de quien busca, sin prisa.
    ...['¿Me podría compartir otro número?', '¿Sabe a qué hora puedo hablarle?', '¿Sigue viviendo en la misma casa?', '¿Me confirma si este sigue siendo su número?', 'Y que me pase su número nuevo.',
        'Es muy necesario.', 'Que sea lo antes posible.', 'Hoy mismo, por favor.', 'Dicha persona no me contesta.'].map(x => ['otra petición o prisa: «' + x + '»', antes(base, x)]),
  ];
  const pasaron = plantados.filter(([, t]) => !critR(t)).map(([n]) => n);
  negativa(!pasaron.length, `${plantados.length} recados que revelan el crédito, dejan salida, dicen que no hace falta responder, piden otra cosa o apuran → crítico`, pasaron.join(' · '));
  // Los nombres sin distinguir acentos.
  const eM = entradaRecado({ cliente: 'KARLA MARTINEZ RUIZ', nombreRef: 'ANDREA MARTINEZ HERNANDEZ' });
  const dM = { ...D_R, cli: 'la señorita Karla Martinez' };
  const gM = gestorRecado(dM, 'favor', 'normal', 'ANDREA MARTINEZ HERNANDEZ', [], ['el señor Rogelio Castillo', 'la señorita Leticia Rios']);
  const tM = RB.renderRecado(PR_('f01'), dM).replace(/Martinez/g, 'Martínez');
  ok(!critR(tM, gM, eM), 'a quien busca escrito «Martínez» (en los datos, MARTINEZ) pasa', critR(tM, gM, eM));
  negativa(!!critR(tM.replace('señorita Andrea.', 'señorita Andrea Hernández.'), gM, eM) && !!critR(antes(tM, 'También me dio su número la señorita Leticia Ríos.'), gM, eM),
    'los apellidos de la referencia con acento («Hernández») y un nombre de los ejemplos con acento («Ríos») → crítico');
  const dGa = { ...D_R, yo: 'Garcia', yoPila: 'Garcia' };
  const tGa = RB.renderRecado(PR_('f01'), dGa).replace(/Garcia/g, 'García');
  ok(!critR(tGa, gestorRecado(dGa, 'favor', 'normal', 'ANDREA ALVAREZ LUCAS'), entradaRecado({ yo: 'Garcia' })), 'el gestor capturado «Garcia» que el modelo escribe «García»: su presentación vale');
  // El cierre cuando la referencia y el cliente comparten nombre (padre e hijo «Juan»).
  const dJ = { ...D_R, tnRef: 'señor Juan', cli: 'el señor Juan Humberto Perez' };
  const eJ = entradaRecado({ cliente: 'JUAN HUMBERTO PEREZ LUNA', nombreRef: 'JUAN' });
  const tJ = RB.renderRecado(PR_('c01'), dJ);
  ok(!critR(tJ, gestorRecado(dJ, 'cierre', 'normal', 'JUAN'), eJ), 'el cierre a la referencia «Juan» cuando el cliente es Juan Humberto: su saludo no cuenta como nombrar a quien busca', critR(tJ, gestorRecado(dJ, 'cierre', 'normal', 'JUAN'), eJ));
  negativa(!!critR(tJ.replace(/ Que tenga /, ' Ya no buscaré a Juan Humberto por aquí. Que tenga '), gestorRecado(dJ, 'cierre', 'normal', 'JUAN'), eJ), 'en ese cierre, nombrar a Juan Humberto → crítico');
  // Las marcas de cada modo, con las palabras naturales del prompt.
  const q01 = RB.renderRecado(PR_('q01'), D_R);
  const tQ = q01.replace(/Gracias por decirme que le avisaría a la señorita Karla Alvarez\./, 'Muchas gracias por ofrecerse a avisarle a la señorita Karla Alvarez.');
  const c03 = RB.renderRecado(PR_('c03'), D_R);
  const tC = c03.replace(/No le escribiré más mensajes como este\./, 'Ya no le enviaré más mensajes por este motivo.');
  ok(tQ !== q01 && tC !== c03 && !critR(tQ, gestorRecado(D_R, 'quedo-de-avisarle', 'normal', 'ANDREA ALVAREZ LUCAS')) && !critR(tC, gestorRecado(D_R, 'cierre', 'normal', 'ANDREA ALVAREZ LUCAS'))
     && RB.modoDeTextoRecado(tQ) === 'quedo-de-avisarle' && RB.modoDeTextoRecado(tC) === 'cierre',
    '«Muchas gracias por ofrecerse a avisarle» y «Ya no le enviaré más mensajes por este motivo» pasan en su modo y el freno los reconoce', critR(tQ, gestorRecado(D_R, 'quedo-de-avisarle', 'normal', 'ANDREA ALVAREZ LUCAS')) + ' ' + critR(tC, gestorRecado(D_R, 'cierre', 'normal', 'ANDREA ALVAREZ LUCAS')));
  // El teléfono muerto dice que el número ya no entra.
  const gT = gestorRecado(D_R, 'telefono-muerto', 'normal', 'ANDREA ALVAREZ LUCAS');
  const tT = ['t01', 't02', 't03', 't04', 't05'].map(id => RB.renderRecado(PR_(id), D_R));
  ok(tT.every(t => !critR(t, gT)), 'los cinco de teléfono muerto pasan en su modo', tT.map(t => critR(t, gT)).filter(Boolean).join(' | '));
  negativa(/ya no entra/.test(critR(base, gT)), 'un favor cualquiera (sin decir que el número ya no entra) como teléfono muerto → crítico');
}
{
  // El modo por el texto (lo que el freno lee de lo que escribió el modelo).
  const D = { franja: 'tarde', tnRef: 'señorita Paola', cli: 'la señorita Diana Garza', yo: 'Angel Ubaldo', yoPila: 'Angel' };
  const mal_ = RB.PLANTILLAS_RECADO.filter(p => !(p.requiere_nombre_ref && !D.tnRef)).filter(p => {
    const t = RB.renderRecado(p, D);
    const esperado = p.modo === 'telefono-muerto' ? 'favor' : p.modo;
    return RB.modoDeTextoRecado(t) !== esperado || !RB.pareceRecado(t);
  }).map(p => p.id);
  ok(!mal_.length, 'cada uno de los 31 se reconoce por su texto: los cierres como cierre, los de «quedó de avisarle» como tal, los demás como favor; todos «parecen recado»', mal_.join(' '));
  negativa(RB.modoDeTextoRecado(RB.renderRecado(PR_('f01'), D).replace(/ Que tenga /, ' Ya no le escribiré por esto. Que tenga ')) === 'cierre',
    'un favor con «Ya no le escribiré por esto» se leería como cierre: por eso la revisión lo prohíbe fuera del cierre');
  ok(!RB.pareceRecado('Buenas tardes, señor Israel. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta *#01-01-08624-0081426* tiene *$1,533 de atraso*.'), 'un cobro a ese mismo teléfono no cuenta como recado');
}
// Tres recados como los escribiría el modelo con sus palabras (sin la huella
// de ninguna plantilla): pasan la revisión de su modo y se reconocen por su
// texto (los frenos de J los leen del historial).
const TEXTOS_IA = {
  favor: 'Buenas tardes, señorita Andrea. Soy Angel Ubaldo, de Banco Azteca, y tengo anotado su número como referencia de la señorita Karla Alvarez; estos días no he podido hablarle. ¿Me haría el favor de avisarle que me busque por este mismo número? Que tenga una excelente tarde.',
  quedo: 'Buenas tardes, señorita Andrea. Soy Angel, de Banco Azteca. Muchas gracias porque me dijo que le avisaría a la señorita Karla Alvarez; todavía no logro hablarle. ¿Le podría recordar que me busque por este mismo número? Que tenga una excelente tarde.',
  cierre: 'Buenas tardes, señorita Andrea. Muchas gracias por responderme, y disculpe la molestia que le causé con mi mensaje. Ya no le voy a escribir por este motivo. Que tenga una excelente tarde.',
};
{
  const modos = { favor: 'favor', quedo: 'quedo-de-avisarle', cierre: 'cierre' };
  const mal_ = Object.entries(TEXTOS_IA).filter(([k, t]) => {
    const gr = revisarR(t, E_R, gestorRecado(D_R, modos[k], 'normal', 'ANDREA ALVAREZ LUCAS'));
    return !gr.ok || RB.idDeRecado(t) !== '' || RB.modoDeTextoRecado(t) !== modos[k] || !RB.pareceRecado(t);
  }).map(([k]) => k);
  ok(!mal_.length, 'un favor, un «quedó de avisarle» y un cierre con palabras del modelo (sin huella del banco) pasan la revisión de su modo y se reconocen por su texto', mal_.join(' '));
}
if (E.IA_CON_EJEMPLOS) {
  // El modelo obediente (reescribe cada ejemplo del prompt con los nombres de
  // verdad) pasa en la matriz de modos, largos, nombres, horas y gestores.
  const fallas = [];
  let n = 0;
  const notas = ['', 'su numero esta fuera de servicio', 'quedo de avisarle', 'dice que no lo conoce'];
  for (const nota of notas) for (const extension of ['normal', 'corto']) for (const cliente of ['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA', 'TORRES REYNA JUAN MANUEL', 'MA. DEL CARMEN RUIZ'])
    for (const nombreRef of ['ANDREA ALVAREZ LUCAS', 'Pedro Gomez', 'Referencia sin nombre']) for (const yo of ['Angel Ubaldo', 'García']) for (const hora of [10, 16, 20]) {
      const e = entradaRecado({ cliente, nombreRef, yo, nota, extension });
      const ahora = new Date(Date.UTC(2026, 9, 6, hora + 6, 30));
      const plan = RB.planDelRecado(e, { ahora });
      if (!plan) { fallas.push(`sin plan: ${nota} ${cliente} ${nombreRef}`); continue; }
      const pr = P.armarGestorIA(RB.entradaParaElModelo(e), { ahora, recado: plan });
      n++;
      const t = obedienteRecado(pr.systemPrompt);
      const gr = revisarR(t, e, pr.gestor);
      if (!gr.ok) fallas.push(`${nota || 'favor'} ${extension} ${cliente} / ${nombreRef} / ${yo} ${hora}h obediente: ${criticos(gr).slice(0, 200)} «${t.slice(0, 160)}»`);
      // r3 · Cada ejemplo reescrito con los nombres de verdad: solo el calco.
      for (let cual = 0; cual < plan.ejemplos.length; cual++) {
        const tc = copiaRecado(pr.systemPrompt, { cual });
        const grc = revisarR(tc, e, pr.gestor);
        // (Un recado tan corto que su cuerpo no llega a 6 secuencias no se mide: pasa.)
        const corto = G.calcoAngelIA(tc, [], { literales: pr.gestor.exentasCalco || [] }).n < 6;
        if (corto ? !grc.ok : (grc.ok || !soloCalco(grc))) fallas.push(`${nota || 'favor'} ${extension} ${cliente} / ${nombreRef} / ${yo} ${hora}h copia ej${cual} (${plan.ejemplos[cual].id}): ${grc.ok ? 'pasó (sin calco)' : criticos(grc).slice(0, 200)} «${tc.slice(0, 160)}»`);
      }
    }
  ok(!fallas.length && n >= 500, `en ${n} prompts del recado (4 modos × 2 largos × 4 clientes × 3 referencias × 2 gestores × 3 horas): el obediente (la entrada, lo de su modo y la petición con su verbo) pasa; cada ejemplo reescrito con los nombres de verdad solo cae por el calco`, fallas.slice(0, 3).join(' | '));
}

// ── J · EL RECADO EN EL HANDLER: EL RESPALDO Y LOS FRENOS ──────────────
if (E.IA_CON_EJEMPLOS) {
  console.log('\nJ · el recado en el handler: el modelo, el banco de recados de respaldo y los frenos (tarda unos 15 s de verdad)');
  {
    const r = await pedir(crudoRecado({ ahora: aLas(1, 15) }));
    const pals = r.js.palancas || [];
    ok(r.js.modelo !== 'banco-recado' && r.js.final.ok && r.js.final.revision.ok && r.llamadas === 1 && r.js.respaldo && /^f\d\d$/.test(r.js.respaldo.id)
       && pals.filter(x => x.startsWith('recado:')).length === 4 && pals.some(x => x.startsWith('recado-ya:')),
      'Gemini contesta bien: sale el MODELO (1 llamada), con las palancas de los ejemplos que vio y el respaldo dicho', `${r.js.modelo} · ${r.llamadas} · ${JSON.stringify(pals)}`);
    ok(/ángulo:\s+ejemplos de recados · (?:[f]\d\d ?){4}\(favor, normal\)/.test(r.js.diagnostico || ''), 'el diagnóstico dice qué recados vio', (r.js.diagnostico || '').match(/ángulo:.*$/m)?.[0]);
    ok(!/Andrea|Karla|Alvarez/.test((r.js.memoriaEscrita || {})['iaVar:recado'] || ''), 'el recado del modelo: los nombres fuera de la memoria de variedad de todos los recados');
  }
  const fallosR = [
    ['429', '429', /Gemini 429/], ['aborto a los 8,6 s', 'aborto', /no contestó en 8\.5 s/], ['página HTML 5xx', 'html', /Gemini 502: Gemini contestó HTTP 502/],
    ['respuesta vacía', 'vacia', /sin texto: El modelo no devolvió texto/], ['bloqueada', 'bloqueada', /sin texto: El filtro de seguridad bloqueó/],
    ['la revisión no pasa tras las vueltas', 'mal', /la revisión no pasó \(.*\) tras las vueltas/], ['sin tiempo para la 2ª vuelta', 'lento-mal', /la revisión no pasó .*y no hubo tiempo para la 2ª vuelta/],
  ];
  for (const [nom, modo, rx] of fallosR) {
    const r = await pedir(crudoRecado({ ahora: aLas(1, 15), clave: '-KJ' + modo, hoja: { refTel: '83499900' + String(fallosR.findIndex(x => x[1] === modo)).padStart(2, '0') } }), { final: true }, modo);
    const f = r.js.final || {};
    const pals = r.js.palancas || [];
    const diag = (r.js.diagnostico || '').match(/ángulo:.*$/m)?.[0] || '';
    const d = { franja: 'tarde', tnRef: 'señorita Andrea', cli: 'la señorita Karla Alvarez', yo: 'Angel Ubaldo', yoPila: 'Angel' };
    ok(r.js.modelo === 'banco-recado' && f.ok && f.recado && rx.test(f.recado.respaldo || '') && /ángulo:\s+respaldo · [ftqc]\d\d \(favor, normal, texto del banco de recados\) · porque: /.test(diag)
       // (r2: las palancas del plan, 'recado:' por cada ejemplo que vio el modelo; el aborto en 8,6 s desde la entrada.)
       && pals.filter(x => x.startsWith('recado:')).length === 4 && pals.some(x => x.startsWith('recado-ya:')) && r.js.respaldo && r.js.respaldo.porque && r.ms < 10000
       && (modo !== 'aborto' || r.ms <= 8600) && !/\.\.$/.test(f.revision && f.revision.resumen || '')
       && RB.verificarRecado(f.texto, d).length === 0 && !/Andrea|Karla|Alvarez/.test((r.js.memoriaEscrita || {})['iaVar:recado'] || ''),
      `${nom}: sale el recado del banco con el motivo («${(f.recado && f.recado.respaldo || '').slice(0, 60)}»), sus palancas, en ${(r.ms / 1000).toFixed(1)} s (${r.llamadas} llamada(s))`,
      `${r.js.modelo} · ${JSON.stringify(f.recado && f.recado.respaldo)} · ${diag} · ${r.ms} ms · ${JSON.stringify(pals)}`);
  }
  {
    const sp = await pedir(crudoRecado({ ahora: aLas(1, 15) }), { solo_prompt: true });
    ok(!/^BANCO ·/.test(sp.js.systemPrompt) && /Así se les escribe a otras referencias/.test(sp.js.systemPrompt) && sp.js.respaldo && /^f\d\d$/.test(sp.js.respaldo.id) && sp.llamadas === 0,
      'solo_prompt: el prompt del modelo (no «BANCO · id») y respaldo.id, sin llamar al modelo');
    // Fuera del alcance (sin el nombre del gestor): como en la v459, el modelo
    // con el prompt de siempre y, si falla, sin mensaje.
    const r = await pedir(crudoRecado({ ahora: aLas(1, 15), gestor: '' }), { final: true }, '429');
    ok(r.js.final && r.js.final.ok === false && r.js.modelo !== 'banco-recado' && !/Así se les escribe/.test(r.js.systemPrompt || ''), 'fuera del alcance (sin nombre del gestor) con 429: final.ok false, como en la v459', JSON.stringify(r.js.final && r.js.final.motivo));
    // Un nombre que el guardarraíl lee como tuteo («Tomas»): el banco primero, sin modelo.
    const t = await pedir(crudoRecado({ ahora: aLas(1, 15), cliente: clienteDe('TOMAS PEREZ LOPEZ', '01-01-09300-1774741', '8345550198') }), { final: true });
    ok(t.js.modelo === 'banco-recado' && t.llamadas === 0 && !(t.js.final.recado || {}).respaldo, 'el cliente «Tomas» (tuteo para el guardarraíl): el recado del banco primero, sin gastar vueltas del modelo', `${t.js.modelo} · ${t.llamadas}`);
    const porque = {};
    const pS = RB.planDelRecado(entradaRecado({ cliente: 'MARIA SALDO RUIZ' }), { ahora: new Date(aLas(1, 15)), porque });
    const pK = RB.planDelRecado(entradaRecado({ cliente: 'PEDRO SALAS GARZA' }), { ahora: new Date(aLas(1, 15)) });
    ok(pS === null && /tropieza con el guardarraíl \(recado:/.test(porque.motivo || '') && pK && pK.ejemplos.length === 4,
      'un apellido que el guardarraíl lee como el asunto («Saldo»): también el banco primero; un nombre corto cualquiera («Pedro Salas»), no', porque.motivo);
    // La nota «pidió que no le escriba»: el aviso, sin modelo.
    const nf = await pedir(crudoRecado({ ahora: aLas(1, 15), hoja: { refContexto: 'dijo que no le volviera a escribir' } }), { final: true });
    ok(nf.js.aviso && nf.llamadas === 0, 'la nota «dijo que no le volviera a escribir»: el aviso, sin modelo');
  }
  {
    // r2 · Con el respaldo, las palancas del plan: «Generar otra vez» después
    // de un 429 trae otros ejemplos (con las del banco solo, la guía, volvían
    // los mismos acompañantes).
    const tel = '8347770011';
    const st = {};
    const a = await pedir(crudoRecado({ store: st, ahora: aLas(9, 15), hoja: { refTel: tel } }), { final: true }, '429');
    guardar(st, a.js);
    const b = await pedir(crudoRecado({ store: st, ahora: aLas(9, 15) + 3 * 60e3, hoja: { refTel: tel } }));
    const rep = a.js.gestor.ejemplos.filter(id => b.js.gestor.ejemplos.includes(id));
    ok(a.js.modelo === 'banco-recado' && !rep.length, '429 y luego «Generar otra vez»: ningún ejemplo repetido', `${a.js.gestor.ejemplos.join(' ')} → ${b.js.gestor.ejemplos.join(' ')}`);
    // Negativa: con las palancas del banco en lugar de las del plan, se repiten.
    const st2 = {};
    const crudoA = crudoRecado({ store: {}, ahora: aLas(9, 15), hoja: { refTel: tel } });
    const a2 = await pedir(crudoA, { final: true }, '429');
    const banco = RB.armarRecadoBanco(IE.desdeCrudoIA(crudoA).entrada, { crudo: crudoA, ahora: new Date(aLas(9, 15)) });
    const me = { ...a2.js.memoriaEscrita };
    const rondas = JSON.parse(me['iaPalancas:recado']);
    rondas[rondas.length - 1] = banco.palancas;
    me['iaPalancas:recado'] = JSON.stringify(rondas);
    guardar(st2, { memoriaEscrita: me });
    const b2 = await pedir(crudoRecado({ store: st2, ahora: aLas(9, 15) + 3 * 60e3, hoja: { refTel: tel } }));
    negativa(banco.id === a2.js.respaldo.id && a2.js.gestor.ejemplos.filter(id => b2.js.gestor.ejemplos.includes(id)).length > 0,
      'con las palancas del banco (la guía sola) en el respaldo, «Generar otra vez» volvía a enseñar acompañantes', `${a2.js.gestor.ejemplos.join(' ')} → ${b2.js.gestor.ejemplos.join(' ')}`);
  }
  {
    // Los frenos con lo que escribió el MODELO (sin la huella de una plantilla:
    // TEXTOS_IA, que pasan su revisión, I).
    const tel = '8347770001';
    const st = {};
    const c = await pedir(crudoRecado({ store: st, ahora: aLas(5, 10), hoja: { refTel: tel, refContexto: 'dice que no lo conoce' } }));
    guardar(st, c.js);
    mandarRef(st, tel, TEXTOS_IA.cierre, aLas(5, 10) + 60e3);
    const tras = await pedir(crudoRecado({ store: st, ahora: aLas(6, 10), hoja: { refTel: tel } }));
    ok(c.js.modelo !== 'banco-recado' && tras.js.aviso && /recado de cierre \(redactado, sin plantilla, el /.test(tras.js.aviso) && tras.llamadas === 0,
      'después de un cierre que escribió el modelo (sin huella): ningún recado más, el aviso, sin modelo', String(tras.js.aviso || tras.js.modelo));
    // Negativa: con la lectura de la v459 (solo las huellas del banco), el freno no lo veía.
    const crudoH = { memoria: { ['iaHistorial:tel:' + tel]: st['iaHistorial:tel:' + tel] } };
    const v459 = RB.recibidoPorElTelefono({ memoria: {} }, crudoH, aLas(6, 10), tel, RB.PLANTILLAS_RECADO, { conModelo: false });
    negativa(RB.frenoPorReferencia({ modo: 'favor', recibidos: v459.recibidos }) === null, 'con la lectura de la v459 (solo huellas del banco), el cierre del modelo no frenaba y salía otro favor');
  }
  {
    // Un favor del modelo que trae, sin querer, la huella de un cierre («. Le
    // agradezco mucho que», c01) no es un cierre: no frena.
    const tel = '8347770009';
    const favorConHuella = 'Buenas tardes, señorita Andrea. Le agradezco mucho que lea este mensaje. Soy Angel Ubaldo, de Banco Azteca, y su número me aparece como referencia de la señorita Karla Alvarez. ¿Le podría avisar que me busque por este mismo número? Que tenga una excelente tarde.';
    const crudoH = { memoria: { ['iaHistorial:tel:' + tel]: JSON.stringify([{ quien: 'gestor', texto: favorConHuella, fecha: aLas(5, 9) }]) } };
    const conM = RB.recibidoPorElTelefono({ memoria: {} }, crudoH, aLas(6, 9), tel, RB.PLANTILLAS_RECADO, { conModelo: true });
    const sinM = RB.recibidoPorElTelefono({ memoria: {} }, crudoH, aLas(6, 9), tel, RB.PLANTILLAS_RECADO, { conModelo: false });
    ok(RB.idDeRecado(favorConHuella) === 'c01' && conM.recibidos.length === 1 && conM.recibidos[0].modo === 'favor' && RB.frenoPorReferencia({ modo: 'favor', recibidos: conM.recibidos }) === null,
      'un favor del modelo con la huella de un cierre («. Le agradezco mucho que», c01) cuenta como favor: no frena', JSON.stringify(conM.recibidos.map(x => [x.id, x.modo])));
    negativa(RB.frenoPorReferencia({ modo: 'favor', recibidos: sinM.recibidos }) !== null, 'leído solo por la huella, ese favor era el cierre c01 y frenaba de más');
  }
  {
    const tel = '8347770002';
    const st = {};
    const a = await pedir(crudoRecado({ store: st, ahora: aLas(5, 11), hoja: { refTel: tel } }));
    guardar(st, a.js);
    mandarRef(st, tel, TEXTOS_IA.favor, aLas(5, 11) + 60e3);
    const b = await pedir(crudoRecado({ store: st, ahora: aLas(6, 11), hoja: { refTel: tel, refContexto: 'ella no contesto el recado' } }));
    ok(b.js.aviso && /no contestó/.test(b.js.aviso) && b.llamadas === 0, '«no contestó» después de un recado del modelo: no se le insiste (el aviso, sin modelo)', String(b.js.aviso || b.js.modelo));
  }
  {
    const tel = '8347770003';
    const st = {};
    const a = await pedir(crudoRecado({ store: st, ahora: aLas(5, 12), hoja: { refTel: tel, refContexto: 'quedo de avisarle' } }));
    guardar(st, a.js);
    mandarRef(st, tel, TEXTOS_IA.quedo, aLas(5, 12) + 60e3);
    const b = await pedir(crudoRecado({ store: st, ahora: aLas(7, 12), hoja: { refTel: tel, refContexto: 'quedo de avisarle' } }));
    ok(a.js.modelo !== 'banco-recado' && b.js.aviso && /Un seguimiento es el tope/.test(b.js.aviso) && b.llamadas === 0, 'un «quedó de avisarle» que escribió el modelo es el tope: el segundo da el aviso, sin modelo', String(b.js.aviso || b.js.modelo));
  }
  {
    // Lo que escribió el modelo y se mandó cuenta como la generación pendiente
    // (la guía): no queda entre las descartadas.
    const tel = '8347770004';
    const refCode = RB.codigoRef(tel);
    const t0 = aLas(8, 9);
    const estado = RB.escribirEstado([{ r: refCode, c: 'cX', n: '', id: 'f04', t: t0, d: ['f06', 'f09'], m: [] }]);
    const crudoH = { memoria: { ['iaHistorial:tel:' + tel]: JSON.stringify([{ quien: 'gestor', texto: TEXTOS_IA.favor, fecha: t0 + 60e3 }]) } };
    const entradaH = { memoria: { palancasGastadas: ['recado-ya:' + estado] } };
    const k = { ref10: tel, refCode, cliCode: 'cX', nomCode: '', yoNombres: ['Angel Ubaldo', 'Angel'] };
    const conM = RB.memoriaDelRecado(entradaH, crudoH, t0 + 30 * 60e3, { ...k, conModelo: true });
    const sinM = RB.memoriaDelRecado(entradaH, crudoH, t0 + 30 * 60e3, { ...k, conModelo: false });
    ok(conM.confirmada === 'f04' && !conM.descartadas.length, 'el recado del modelo que se mandó cuenta como la guía mandada (no queda entre las descartadas)', JSON.stringify({ c: conM.confirmada, d: conM.descartadas }));
    negativa(sinM.soltada === 'f04' && sinM.descartadas.includes('f06'), 'con la lectura de la v459, lo mandado por el modelo no contaba: la guía y sus acompañantes quedaban descartados');
  }
}

// ═════════════════════════════════════════════════════════════════
// r3 · LO QUE ENCONTRÓ LA FASE REAL 1 (60 mensajes con el modelo real)
// ═════════════════════════════════════════════════════════════════
// Cada arreglo con su prueba sin red y, donde se puede, la negativa plantada.
console.log('\nK · r3: lo de la fase real 1 (PAX, «Qué buscas», la entrada, el calco, la nota, el seguimiento, Detallado, la 2ª vuelta, la memoria, el recado)');
{
  const MANANA_K = new Date('2026-10-06T16:15:00Z');   // martes 10:15 en Monterrey
  const secK = (sys, t) => { const i = sys.indexOf('## ' + t); if (i < 0) return ''; const j = sys.indexOf('\n## ', i + 3); return sys.slice(i, j < 0 ? undefined : j); };
  const trasEj = (sys, x) => { const i = sys.lastIndexOf('\nEjemplo '); return i > 0 && (typeof x === 'string' ? sys.indexOf(x, i) > i : sys.slice(i).search(x) > 0); };
  const todo = gr => gr.criticos.map(r => r.id + ': ' + r.detalle).join(' | ');
  const antesDe = (t, x) => t.replace(/ (¡?Que tenga [^.!]+[.!])$/, ' ' + x + ' $1');

  // K1 · «PAX» (d19, d20, d22): ni en el prompt ni al cliente.
  {
    const OF = 'Hoy regulariza con $1,210 y con eso cubre tu atraso al día de hoy y tu próximo pago semanal también queda cubierto.';
    const eP = entradaCon({ oferta: OF, montoManual: 760 }, { nombre: 'ANA KAREN LOPEZ GARZA', numCliente: '01-01-09308-1774748' });
    const prP = conEjemplos(eP, MANANA_K);
    const sP = prP.systemPrompt;
    // (v478 · «regulariza» es una campaña: con CAMPANA_V478, la campaña explicada —campana-v478.mjs—
    // en lugar de la oración con el marco de la v459; lo demás, igual.)
    const V478 = !!P.CAMPANA_V478 && !!P.esCampanaV478 && P.esCampanaV478(OF);
    // (v481 · Con CAMPANA_V481, «Qué buscas» es que aproveche la campaña, sin el comprobante.)
    const V481 = !!P.esCampanaV481 && P.esCampanaV481(OF);
    ok(prP.gestor.forma === 'angel' && !/PAX/.test(sP) && (V478 || /Le tengo autorizada una oferta para su cuenta: «…»/.test(sP)) && /origen="lo autorizado para su cuenta"/.test(sP)
       && (V481 ? /Que aproveche la campaña de regularización que tienes autorizada para su cuenta \(abajo\)/.test(secK(sP, 'Qué buscas')) && !/comprobante/.test(secK(sP, 'Qué buscas'))
                : /si no, lo que tienes autorizado para su cuenta/.test(secK(sP, 'Qué buscas')))
       && trasEj(sP, V478 ? 'le explicas la campaña de regularización que tienes autorizada para su cuenta (abajo)' : 'le dices lo que tienes autorizado para su cuenta (abajo), en su propia oración'),
      `con oferta: el prompt no dice «PAX» en ningún lado; «lo que tienes autorizado para su cuenta», ${V478 ? 'como campaña explicada (v478)' : 'en su propia oración, con el marco de la v459 de ejemplo'}`, (sP.match(/.{40}PAX.{40}/) || [''])[0]);
    const d19 = 'Buenos días, señorita Ana. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Estoy por su sector durante el día y quise escribirle antes de continuar porque su cuenta *#01-01-09308-1774748* todavía me aparece con un atraso de *$760*. Más que nada quería saber cómo va con su pago. Si ya realizó el depósito, envíeme su comprobante para revisarlo; si no, le ofreces lo autorizado en el PAX: hoy regulariza con $1,210 y con eso cubre su atraso al día de hoy y su próximo pago semanal también queda cubierto, y puedo pasar a su domicilio. Que tenga un excelente día.';
    const gr19 = revisar(d19, eP, prP.gestor);
    ok(!gr19.ok && /PAX es tu sistema/.test(todo(gr19)), 'd19 de la fase real 1 («si no, le ofreces lo autorizado en el PAX») → crítico', todo(gr19).slice(0, 300));
    const sinRegla = { ...prP.gestor, prohibir: prP.gestor.prohibir.filter(x => !/PAX es tu sistema/.test(x.txt)) };
    negativa(!/PAX/.test(todo(revisar(d19, eP, sinRegla))), 'sin la regla nueva, «PAX» y «le ofreces» pasaban (como en la fase real 1)');
  }

  // K2 · Lo que no sale en sus 60 y el modelo escribía; el Formato en positivo.
  {
    const e0 = entradaCon();
    const pr = conEjemplos(e0);
    const t0 = obedienteDe(pr.systemPrompt);
    ok(revisar(t0, e0, pr.gestor).ok, 'el obediente de base de K pasa', todo(revisar(t0, e0, pr.gestor)));
    const ajenas = ['Mándeme el comprobante para checarlo.', 'Indíqueme qué día le queda.', 'Lo reviso de inmediato.', 'Le ayudo con el trámite.', 'Reviso el estado de la cuenta.',
                    'Dígame qué tan viable es.', 'Favor de mandarme su comprobante.', 'Páseme el dinero cuando llegue.'];
    const pasaron = ajenas.filter(x => revisar(antesDe(t0, x), e0, pr.gestor).ok);
    negativa(!pasaron.length, `lo que no sale en sus 60 y el modelo escribía (${ajenas.length}: «checar», «indíqueme», «de inmediato», «trámite», «estado de la cuenta», «viable», «favor de mandarme», «dinero») → crítico`, pasaron.join(' · '));
    const rx = new RegExp(pr.gestor.prohibir.find(x => /«revisar», «dígame»/.test(x.txt)).src, 'i');
    const suyas = B.PLANTILLAS.filter(p => rx.test(E.renderEjemplo(p, { franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' }))).map(p => p.id);
    ok(!suyas.length, 'ninguno de sus 60 dice esas palabras (la regla no castiga lo que él escribe)', suyas.join(' '));
    const fmt = secK(pr.systemPrompt, 'Formato');
    ok(/«revisar» \(no «checar»\)/.test(fmt) && /«dígame» \(no «indíqueme»\)/.test(fmt) && /«todavía me aparece»/.test(fmt) && /sin «ahorita» ni diminutivos/.test(fmt),
      'el Formato lo dice en positivo y concreto: «revisar», «dígame», pasar a recibir su abono, «todavía me aparece» (sin «ahorita»: 6 de 40 primeras vueltas)');
    // «platicamos» sin respuesta ni acuerdo (d13).
    negativa(!revisar(antesDe(t0, 'Le escribo por lo que platicamos ayer.'), e0, pr.gestor).ok && !revisar(antesDe(t0, 'Como quedamos, paso a su domicilio.'), e0, pr.gestor).ok,
      'sin respuesta ni acuerdo, «lo que platicamos» o «como quedamos» → crítico (d13)');
    ok(revisar(antesDe(t0, 'Es por lo que le comenté hace rato.'), e0, pr.gestor).ok, '«lo que le comenté» (lo que dice él) sí pasa');
    const prH = conEjemplos(entradaCon({ contexto: 'hablé con él ayer, dijo que me buscaba' }));
    ok(prH.gestor.forma === 'angel' && !prH.gestor.prohibir.some(x => /no hubo plática/.test(x.txt)), 'si la nota dice que hablaron, esa regla no aplica');
  }

  // K3 · «Qué buscas» en telegráfico; la fórmula tras «;» no cuenta como repetida.
  {
    const pr = conEjemplos(entradaCon());
    const qb = secK(pr.systemPrompt, 'Qué buscas');
    ok((/ · /.test(qb) || pr.gestor.planGestion && !/comprobante/.test(qb)) && !/qué posibilidad tiene|puedes pasar a su domicilio|que te mande su comprobante para revisarlo/.test(qb) && /no con estas palabras/.test(qb),
      '«Qué buscas» en telegráfico, sin una oración que se pueda copiar («qué posibilidad tiene hoy» salía en el 68 % contra el 15 % suyo)', qb.replace(/\n/g, ' '));
    const d09 = 'Buenos días, señor Francisco. Le escribe Angel Ubaldo, gestor de cobranza de Banco Azteca. Quería ponerme en contacto con usted antes de pasar por su sector porque tengo pendiente revisar la cuenta *#01-01-09300-1774740*, que me sigue apareciendo con *$1,250 de atraso*. Me gustaría saber cómo vamos antes de tomar en cuenta su domicilio dentro del recorrido; si ya realizó algún pago, puede mandarme el comprobante y lo revisamos, y si todavía no, dígame qué posibilidad tiene hoy y si cuenta con alguna cantidad que pueda abonar para pasar a su domicilio a revisar el pendiente. Que tenga un excelente día.';
    const d13 = 'Buenos días, señor Francisco. Nada más quería retomar el mensaje anterior para ver cómo va con su cuenta *#01-01-09300-1774740*, que trae un atraso de *$1,250*. Si ya pudo realizar algún pago, envíeme el comprobante para revisarlo de una vez; y si todavía no, dígame qué posibilidad tiene hoy de abonar algo para ver si paso personalmente por su domicilio ahora que ando en su zona. Que tenga un excelente día.';
    const ant = P.anterioresDesdeIA('[MENSAJES QUE ESTA MISMA PERSONA YA TE LEYÓ]\n· "' + d09 + '"', '', { angel: true });
    const sinC = (x, m) => String(x).replace(/[#$*]?\d[\d.,\-\s]*/g, ' ' + m + ' ');
    const rep = G.frasesCompartidasIA(sinC(G.cuerpoAngelIA(d13), 'qq'), ant.map(a => sinC(a, 'zz')), 9);
    ok(!!rep, 'el comparador conserva las cláusulas de pago y detecta la frase repetida entre d09 y d13', rep);
    const viejoRx = /(?:^|(?<=[.!?…]\s))(?:Y\s+)?[Ss]i\s+(?:usted\s+)?ya\s[^.!?]*[.!?]\s*/gu;
    const viejo = G.cuerpoAngelIA(d09).replace(viejoRx, '');
    negativa(!!G.frasesCompartidasIA(sinC(G.cuerpoAngelIA(d13), 'qq'), [sinC(viejo, 'zz')], 9), 'con la limpieza de la r2 (solo «Si ya…» al empezar la oración), la fórmula se quedaba y tumbaba d13');
  }

  // K4 · La nota: lo que escogía el ángulo, en líneas concretas después de los ejemplos (d24, d25).
  {
    const sN = conEjemplos(entradaCon({ contexto: 'cobra los viernes, trabaja en el mercado' })).systemPrompt;
    // (v477 · Con la oferta de pasar al final, la línea pide el día o la hora sin la visita.)
    ok(trasEj(sN, P.CIERRE_V477 ? 'Que te diga qué día o a qué hora le queda mejor' : 'Que te diga a qué hora (o qué día) le encuentras') && trasEj(sN, 'No le pidas que sea hoy') && !/\bhoy\b/.test(secK(sN, 'Qué buscas')),
      '«cobra los viernes, trabaja en el mercado» (d24): que te diga a qué hora y no pedirle que sea hoy, después de los ejemplos, y sin «hoy» en «Qué buscas»');
    const sV = conEjemplos(entradaCon({ contexto: 'tiene un perro bravo en la entrada' })).systemPrompt;
    ok(sV.indexOf('## Lo que sabes de este cliente') > sV.lastIndexOf('\nEjemplo ') && sV.lastIndexOf('\nEjemplo ') > 0, 'lo que ningún lector reconoció de la nota va después de los ejemplos (posicional)');
    const sC = conEjemplos(entradaCon({ contexto: 'su esposo está enfermo, le cuesta pagar' })).systemPrompt;
    // (v466 · Con PIDE_REQUERIDO al que le cuesta pagar no se le ofrece el parcial: trato amable y su pago.)
    if (P.PIDE_REQUERIDO) {
      const gC = conEjemplos(entradaCon({ contexto: 'su esposo está enfermo, le cuesta pagar' })).gestor;
      ok(!/un parcial también está bien/.test(sC) && gC.prohibir.some(x => /no una parte ni lo que tenga/.test(x.txt || '')),
        '«le cuesta pagar» (d25, v466): sin «un parcial también está bien», y la revisión no deja el parcial (lo que pide es su pago)');
    } else ok(trasEj(sC, 'un parcial también está bien'), '«le cuesta pagar» (d25): que un parcial también está bien, después de los ejemplos');
    const s0 = conEjemplos(entradaCon()).systemPrompt;
    negativa(!/Que te diga a qué hora|No le pidas que sea hoy|un parcial también está bien/.test(s0) && !/## Lo que sabes de este cliente/.test(s0), 'sin nota, ninguna de esas líneas: salen de la nota');
  }

  // K5 · Detallado más completo que Normal.
  {
    const eD = entradaCon({ extension: 'detallado' });
    const prD = conEjemplos(eD), prN = conEjemplos(entradaCon());
    // (v477 r2 · con el largo en palabras, la revisión ya no cuenta oraciones.)
    const sinLibres = P.CIERRE_V477 && P.TONO_POR_PRESION;
    if (prD.gestor.planGestion) {
      const minLibre = p => p.gestor.largoAngel[0] - p.gestor.literales.reduce((n,t)=>n+t.split(/\s+/).length,0);
      ok(trasEj(prD.systemPrompt, 'En Detallado, desarrolla únicamente') && minLibre(prD) === minLibre(prN) && prD.gestor.largoAngel[1] > prN.gestor.largoAngel[1],
        'Detallado permite más desarrollo, sin forzar relleno para superar a Normal');
    } else ok(trasEj(prD.systemPrompt, P.TONO_POR_PRESION ? 'Más completo que ellos (el largo, abajo)' : 'Más completo que ellos: de 7 a') && (sinLibres ? prD.gestor.libres === null && prN.gestor.libres === null : prD.gestor.libres[0] === 7 && prN.gestor.libres[0] === 5),
      'Detallado: «Más completo que ellos: de 7 a 9 oraciones», después de los ejemplos, y la revisión de largo empieza en 7 (Normal, 5)', JSON.stringify([prD.gestor.libres, prN.gestor.libres]));
    const tD = obedienteDe(prD.systemPrompt), tN = obedienteDe(prN.systemPrompt);
    ok(revisar(tD, eD, prD.gestor).ok && (prD.gestor.planGestion || tD.split(/\s+/).length > tN.split(/\s+/).length), `el obediente Detallado pasa sin imponer más palabras de las necesarias (${tD.split(/\s+/).length} contra ${tN.split(/\s+/).length} palabras)`, todo(revisar(tD, eD, prD.gestor)));
    negativa(!/Más completo que ellos/.test(prN.systemPrompt), 'Normal no lo pide');
  }

  // K5b · Presión Alta: «pasar a recibirle su abono», no «páseme el dinero» (d31).
  {
    const sA = conEjemplos(entradaCon({ tono: 'alta' })).systemPrompt;
    const sAn = conEjemplos(entradaCon({ tono: 'alta' }), new Date('2026-10-02T02:00:00Z')).systemPrompt;
    // (v466 · Con PIDE_REQUERIDO, «a recibir su pago».)
    const RECIBE = P.PIDE_REQUERIDO ? 'paso a su domicilio a recibir su pago' : 'paso a su domicilio a recibirle su abono';
    // (v477 · Con la oferta de pasar al final, Alta ya no da «Hoy paso a su domicilio…»: la visita va en la oferta.)
    if (P.CIERRE_V477) ok(!/(?:Hoy|Mañana) paso a su domicilio/.test(sA + sAn) && trasEj(sA, 'Al final, antes de la despedida, tal cual: «') && trasEj(sAn, 'Al final, antes de la despedida, tal cual: «'),
      'Presión Alta: sin «Hoy paso a su domicilio» ni «Mañana…»; la visita va en la oferta del final, después de los ejemplos');
    else ok(trasEj(sA, `(por ejemplo: «Hoy ${RECIBE}», con tus palabras)`) && trasEj(sAn, `«Mañana ${RECIBE}»`),
      `Presión Alta: el ejemplo de cómo se dice («Hoy ${RECIBE}»; de noche, «Mañana…»), después de los ejemplos`);
  }

  // K6 · La regla de la lista con su propio nombre (d07, d33).
  {
    const e0 = entradaCon();
    const pr = conEjemplos(e0);
    const t0 = obedienteDe(pr.systemPrompt);
    const gr = revisar(antesDe(t0, 'Paso a recogerlo en la tarde.'), e0, pr.gestor);
    ok(!gr.ok && /«recoger»/.test(todo(gr)) && !/«sector»|«realizar»|«cubrir»/.test(todo(gr)), '«recogerlo» → crítico, y la corrección ya no le dice que tampoco diga «sector», «realizar» ni «cubrir» (que él usa)', todo(gr).slice(0, 300));
    negativa(/«sector»/.test(G.NO_DECIR_GESTOR_IA.find(f => /recog/.test(f.rx.source)).nombre), 'con el nombre de la lista de siempre, la corrección le prohibía «sector», «realizar» y «cubrir»');
  }

  // K7 · El calco de un ejemplo (d40 = p24 al 100 %).
  {
    const rP = p => E.renderEjemplo(p, { franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' });
    let max = 0, par = '';
    for (const a of B.PLANTILLAS) for (const b of B.PLANTILLAS) if (a !== b && a.tipo === b.tipo) { const k = G.calcoAngelIA(rP(a), [rP(b)]).parte; if (k > max) { max = k; par = a.id + '/' + b.id; } }
    ok(max < G.CALCO_TOPE_IA, `entre sus 60 (del mismo tipo) ninguno es calco de otro: el que más, ${par} con ${Math.round(max * 100)} % (tope ${Math.round(G.CALCO_TOPE_IA * 100)} %)`);
    const DR = { franja: 'tarde', tnRef: 'señorita Paola', cli: 'el señor Rogelio Castillo', yo: 'Angel Ubaldo', yoPila: 'Angel' };
    const rr = p => { try { return RB.renderRecado(p, DR); } catch (e) { return ''; } };
    let maxR = 0, parR = '';
    for (const a of RB.PLANTILLAS_RECADO) for (const b of RB.PLANTILLAS_RECADO) if (a !== b && a.modo === b.modo) { const ta = rr(a), tb = rr(b); if (!ta || !tb) continue; const k = G.calcoAngelIA(ta, [tb]).parte; if (k > maxR) { maxR = k; parR = a.id + '/' + b.id; } }
    ok(maxR < G.CALCO_TOPE_IA, `entre sus 31 recados (del mismo modo) ninguno es calco de otro: el que más, ${parR} con ${Math.round(maxR * 100)} %`);
    const d40 = 'Buenos días, señor Marco. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy me toca recorrer su sector y quise escribirle antes porque en mi revisión aparece todavía pendiente la cuenta *#01-01-09346-1774786*, con *$1,120 de atraso*. Quería saber si ya tuvo oportunidad de atender ese pago o si aún sigue pendiente. Si ya quedó cubierto, envíeme el comprobante y lo reviso para confirmar que todo esté correcto; si no, cuénteme con qué posibilidad cuenta hoy y, si tiene algún abono disponible, puedo pasar personalmente cuando esté por su domicilio. Que tenga un muy buen día.';
    // (d40 salió de p24 como él lo escribió: la v465. Con la v466, sus 60 nuevos ya no lo traen.)
    const p24 = E.renderEjemplo(B.PLANTILLAS_V465.find(p => p.id === 'p24'), { franja: 'manana', yo: 'Angel Ubaldo', yoPila: 'Angel' });
    const e40 = entradaCon({ montoManual: 1120 }, { nombre: 'MARCO ANTONIO ESTRADA PALOMO', numCliente: '01-01-09346-1774786' });
    const g40 = { ...conEjemplos(e40, MANANA_K).gestor, textosEjemplo: [p24] };
    const gr40 = revisar(d40, e40, g40);
    ok(G.calcoAngelIA(d40, [p24]).parte >= 0.9 && !gr40.ok && /Es casi el Ejemplo 1/.test(todo(gr40)), `d40 de la fase real 1 es p24 al ${Math.round(G.calcoAngelIA(d40, [p24]).parte * 100)} %: con p24 entre sus ejemplos → crítico («Es casi el Ejemplo 1…»)`, todo(gr40).slice(0, 200));
    const sinCalco = revisar(d40, e40, { ...g40, textosEjemplo: [] });
    // (v466 · Con PIDE_REQUERIDO, d40 también cae por la zona y el parcial: sin la medida, lo que ya no sale es el calco.)
    negativa(P.PIDE_REQUERIDO ? !/Es casi el Ejemplo/.test(todo(sinCalco)) : sinCalco.ok, 'sin la medida del calco (la r2: solo el aviso de 12 palabras), d40 pasaba' + (P.PIDE_REQUERIDO ? ' (v466: el calco no se cazaba)' : ''), todo(sinCalco));
    const f07 = RB.renderRecado(PR_('f07'), { ...DR, franja: 'noche' });
    const r05 = 'Buenas noches, señorita Maria. Soy Angel, de Banco Azteca. Hoy intenté hablar con el señor Jose Luis Hernandez y no fue posible; como su número me aparece como referencia, le escribo a usted por este medio. Si llega a verle, pídale por favor que me busque por este mismo número. Que tenga una excelente noche.';
    ok(G.calcoAngelIA(r05, [f07]).parte >= G.CALCO_TOPE_IA, `r05 (recado) calca f07: ${Math.round(G.calcoAngelIA(r05, [f07]).parte * 100)} %`);
  }

  // K8 · El trato tecleado (d34: «Sra. Patricia Leal» salía «señorita Patricia»).
  {
    ok(E.tratoTecleado('Sra. Patricia Leal') === 'señora' && E.tratoTecleado('SR JUAN PEREZ') === 'señor' && E.tratoTecleado('Srita. Ana Ruiz') === 'señorita' && E.tratoTecleado('Doña Rosa') === 'señora'
       && E.tratoTecleado('Patricia Leal') === '' && E.tratoTecleado('Sergio Ramos') === '' && E.tratoTecleado('Donato Ruiz') === '', 'el trato tecleado: Sra./Sr./Srita./Doña, y nada en un nombre sin él (Sergio, Donato)');
    const eL = { tipo: 'cobranza', cliente: { nombre: 'Sra. Patricia Leal', numCliente: '' }, memoria: {},
                 opciones: { variante: 'libre', relacion: 'deudor', nombre: 'Sra. Patricia Leal', montoManual: 1450, incluirMonto: true, nombreGestor: 'Ramón García', etapa: 'visita', objetivo: 'hoy', tono: 'media', extension: 'normal', telefono: '8341239876' } };
    const prL = conEjemplos(eL);
    const entL = (secK(prL.systemPrompt, 'El cliente').match(/Empieza así[^\n]*/) || [''])[0];
    ok(prL.gestor.forma === 'angel' && /Se llama señora Patricia/.test(prL.systemPrompt) && /señora Patricia/.test(entL), 'en «Un número libre», «Sra. Patricia Leal»: «señora Patricia» (en la entrada y en el cliente)', entL);
    negativa(P.casoGestorIA(eL, { ahora: AHORA_C }).trato === 'señorita', 'sin el trato tecleado (casoGestorIA, la v459), era «señorita Patricia»');
  }

  // K9 · El recado: el pronombre por el género de su trato, lo concreto en el prompt, las frases rotadas.
  {
    const dM = { franja: 'noche', tnRef: 'señorita Maria', cli: 'el señor Jose Luis Hernandez', yo: 'Angel Ubaldo', yoPila: 'Angel' };
    const eM = entradaRecado({ cliente: 'JOSE LUIS HERNANDEZ CRUZ', nombreRef: 'MARIA DEL CARMEN SOTO' });
    const r05p = 'Buenas noches, señorita Maria. Soy Angel Ubaldo, de Banco Azteca. Como no he podido comunicarme con el señor Jose Luis Hernandez y su número me aparece como referencia, le escribo a usted por este medio. Si llega a hablar con él, coméntele por favor que me busque por este mismo número. Que tenga una excelente noche.';
    const grM = revisarR(r05p, eM, gestorRecado(dM, 'favor', 'normal', 'MARIA DEL CARMEN SOTO'));
    ok(grM.ok, '«con él» del señor Jose Luis (r05, primera vuelta): pasa (con trato se sabe que es él)', todo(grM));
    const dF = { franja: 'noche', tnRef: 'señorita Martha', cli: 'la señorita Blanca Guerrero', yo: 'Ramón García', yoPila: 'Ramón' };
    const eF = entradaRecado({ cliente: 'BLANCA ESTELA GUERRERO MATA', nombreRef: 'Martha Elena Rocha', yo: 'Ramón García' });
    const r12 = 'Buenas noches, señorita Martha. Soy Ramón García, de Banco Azteca. Su número me aparece como referencia de la señorita Blanca Guerrero, y el teléfono que tengo de ella ya no entra. ¿Podría avisarle que me busque por este mismo número? Que tenga una excelente noche.';
    const grF = revisarR(r12, eF, gestorRecado(dF, 'telefono-muerto', 'normal', 'Martha Elena Rocha'));
    ok(grF.ok, '«de ella» de la señorita Blanca (r12, el único respaldo de la fase real 1): pasa', todo(grF));
    const malos = [
      ['«de ella» de un señor', r12.replace('la señorita Blanca Guerrero', 'el señor Blanco Guerrero'), gestorRecado({ ...dF, cli: 'el señor Blanco Guerrero' }, 'telefono-muerto', 'normal', 'Martha Elena Rocha'), eF],
      ['«con él» de una señorita', r05p.replace('el señor Jose Luis Hernandez', 'la señorita Josefina Hernandez'), gestorRecado({ ...dM, cli: 'la señorita Josefina Hernandez' }, 'favor', 'normal', 'MARIA DEL CARMEN SOTO'), eM],
      ['«con él» sin trato', r05p.replace('el señor Jose Luis Hernandez', 'Jose Luis Hernandez Cruz'), gestorRecado({ ...dM, cli: 'Jose Luis Hernandez Cruz' }, 'favor', 'normal', 'MARIA DEL CARMEN SOTO'), eM],
    ];
    const pasaron = malos.filter(([, t, g, e]) => revisarR(t, e, g).ok).map(([n]) => n);
    negativa(!pasaron.length, 'el pronombre del otro género, o cualquiera sin trato → crítico', pasaron.join(' · '));
    // El prompt: lo concreto para «no he podido hablarle»; sin trato, sin «con él / con ella».
    const planDe = (cliente, nota = '', i = 0) => {
      const e = entradaRecado({ cliente, nota, nombreRef: ['ANDREA ALVAREZ LUCAS', 'Pedro Gomez', 'Referencia sin nombre'][i % 3] });
      e.cliente.numCliente = '01-01-093' + String(20 + i) + '-17748' + String(10 + i);
      e.opciones.telefono = '83411133' + String(10 + i);
      const ahora = new Date(Date.UTC(2026, 9, 5 + (i % 5), 15 + (i % 6), 30));
      const plan = RB.planDelRecado(e, { ahora });
      return plan ? { plan, pr: P.armarGestorIA(RB.entradaParaElModelo(e), { ahora, recado: plan }) } : null;
    };
    // (Con el plan del recado: solo con el interruptor encendido.)
    if (E.IA_CON_EJEMPLOS) {
      const conT = planDe('KARLA ALVAREZ RUIZ'), sinT = planDe('TORRES REYNA JUAN MANUEL', '', 1);
      ok(conT && sinT && trasEj(conT.pr.systemPrompt, '«no he podido comunicarme» o «no he logrado hablarle»') && !/no escribas «con él»/.test(conT.pr.systemPrompt)
         && /no escribas «con él», «con ella» ni «de ella»/.test(sinT.pr.systemPrompt) && /Pides y te despides, como en los ejemplos/.test(conT.pr.systemPrompt),
        'el prompt del favor: «no he podido comunicarme» o «no he logrado hablarle»; sin trato, además, sin «con él / con ella / de ella»; en el Formato, «Pides y te despides» (sin «le agradecería»)', sinT ? sinT.plan.d.cli : '');
    }
    const malQ = RB.FRASES_QUEDO.filter(f => !RB.QUEDO_TEXTO_RX.test(f.replace('{cli}', 'la señorita Karla Alvarez')));
    const malC = RB.FRASES_CIERRE.filter(f => !RB.CIERRE_TEXTO_RX.test(f));
    ok(!malQ.length && !malC.length, `las ${RB.FRASES_QUEDO.length} formas del «quedó de avisarle» y las ${RB.FRASES_CIERRE.length} del cierre casan su marca (el freno las sigue reconociendo)`, [...malQ, ...malC].join(' · '));
    negativa(!RB.QUEDO_TEXTO_RX.test('Gracias por su tiempo') && !RB.CIERRE_TEXTO_RX.test('Gracias por su tiempo'), 'una frase sin la marca no la reconoce el freno (la prueba de arriba lo caza)');
    if (E.IA_CON_EJEMPLOS) {
      const quedos = new Set(), cierres = new Set(), entradasF = new Set(), conPregCierre = [], verbosMal = [];
      for (let i = 0; i < 20; i++) {
        const q = planDe(['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA'][i % 2], 'quedo de avisarle', i);
        const c = planDe(['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA'][i % 2], 'dice que no lo conoce', i);
        const f = planDe(['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA'][i % 2], '', i);
        if (q) { quedos.add(RB.FRASES_QUEDO.findIndex(f => q.plan.fraseQuedo.startsWith(f.split('{cli}')[0].trimEnd()))); if (!q.pr.systemPrompt.includes('dilo así: «' + q.plan.fraseQuedo + '»') || /(?<![\p{L}])a el(?![\p{L}])/u.test(q.plan.fraseQuedo)) verbosMal.push('quedó sin su frase: ' + q.plan.fraseQuedo); }
        if (c) { cierres.add(c.plan.fraseCierre); if (/¿/.test(c.plan.entrada)) conPregCierre.push(c.plan.entrada); }
        if (f) {
          entradasF.add(E.formaDeApertura(f.plan.entrada).s);
          const v = (f.plan.ejemplos[0].texto.match(/me\s+(busque|escriba|marque)\b[^.?]*?por\s+este\s+mismo\s+n[uú]mero/i) || [])[1] || 'busque';
          if (f.plan.verbo !== v.toLowerCase() || !f.pr.systemPrompt.includes(`que te ${f.plan.verbo} por este mismo número`)) verbosMal.push(f.plan.ejemplos[0].id + ': ' + f.plan.verbo);
        }
      }
      ok(quedos.size >= 3 && !quedos.has(-1) && cierres.size >= 3 && entradasF.size >= 3 && !conPregCierre.length && !verbosMal.length,
        `en 20 referencias: el «quedó» con ${quedos.size} formas de Angel, el cierre con ${cierres.size}, la entrada del favor con ${entradasF.size} (el cierre nunca con «¿Cómo está?») y la petición con el verbo de la guía`,
        [...conPregCierre, ...verbosMal].join(' · '));
    }
    // El aviso de «no pide nada» no va en el cierre (por diseño no pide nada).
    const c01 = RB.renderRecado(PR_('c01'), D_R);
    const grC = revisarR(c01, E_R, gestorRecado(D_R, 'cierre', 'normal', 'ANDREA ALVAREZ LUCAS'));
    const sinGestor = G.validarSalidaIA(c01, { contexto: 'mensajes', relacion: 'referencia', permitirCifras: false, cifrasEsperadas: [] });
    ok(grC.ok && !grC.avisos.some(a => a.id === 'cierre'), 'el recado de cierre ya no lleva el aviso «La última línea no pide nada concreto»');
    negativa(sinGestor.avisos.some(a => a.id === 'cierre'), 'sin saber que es el recado de cierre (el teléfono), el aviso sale (el que era falso)');
  }

  if (E.IA_CON_EJEMPLOS) {
    const cliK = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099');
    // K10 · La 2ª vuelta ve su intento (forma de Angel); fuera, la de siempre.
    {
      // v464 · Con REPARAR_ANGEL, «Ahorita…» lo quita el código sin la 2ª vuelta
      // (cobro-v464.mjs): el mecanismo de la 2ª vuelta se prueba con «trámite».
      CAPTURA.length = 0;
      const marcaK = P.REPARAR_ANGEL ? 'El trámite me aparece pendiente' : 'Ahorita me aparece pendiente';
      const r = await pedir(crudoDe({ cliente: cliK, clave: '-KK2', ahora: aLas(1, 15) }), { final: true }, P.REPARAR_ANGEL ? 'tramite' : 'ahorita');
      const seg = CAPTURA[1] || '';
      ok(r.llamadas === 2 && r.js.final.revision.ok && new RegExp('Tu intento fue este:\\n«[^»]*' + marcaK + '[^»]*»\\nCambia SOLO lo que se marcó arriba y deja lo demás con tus palabras; no lo reemplaces por uno de los ejemplos\\.').test(seg),
        'la 2ª vuelta (forma de Angel) ve su intento y cambia SOLO lo marcado, sin refugiarse en un ejemplo (d24 pasó de 8 % a 90 % de p10 por un «ahorita»)', seg.slice(-260));
      if (P.REPARAR_ANGEL) {
        const ra = await pedir(crudoDe({ cliente: cliK, clave: '-KK2b', ahora: aLas(1, 15) }), { final: true }, 'ahorita');
        ok(ra.llamadas === 1 && ra.js.final.revision.ok && ra.js.final.reparo && ra.js.final.reparo.primera && !/ahorita/i.test(ra.js.final.texto),
          'v464: «Ahorita…» lo quita el código, sin la 2ª vuelta del modelo (1 llamada)', `${ra.llamadas} · ${JSON.stringify(ra.js.final.reparo)}`);
      }
      CAPTURA.length = 0;
      await pedir(crudoDe({ cliente: cliK, clave: '-KK3', hoja: { etapa: 'dialogo' }, ahora: aLas(1, 15) }), { final: true }, 'ahorita');
      negativa(CAPTURA.length >= 2 && !/Tu intento fue este/.test(CAPTURA[1]), 'fuera de las formas con ejemplos («Saber qué pasó»), la 2ª vuelta es la de siempre, sin el intento', String(CAPTURA.length));
      ok(AP.INTENTO_TERCERA_RX.test(String(G.revisarYCorregirIA)), 'la frase de la 3ª vuelta que se cambia por su intento sigue en revisarYCorregirIA (ia-guardrail.js)');
      negativa(!AP.INTENTO_TERCERA_RX.test('Tu intento anterior volvió a fallar. Escríbelo de nuevo:'), 'si esa frase cambia, la prueba de arriba sale rojo');
    }
    // K11 · La memoria guarda lo que se entrega, no el borrador (16 de 59 en la fase real 1).
    {
      const st = {};
      const r = await pedir(crudoDe({ cliente: cliK, clave: '-KK4', ahora: aLas(1, 15), store: st }), { final: true }, 'ahorita');
      const me = r.js.memoriaEscrita || {};
      const borrador = ((r.js.gemini.candidates || [])[0].content.parts || []).map(p => p.text).join('');
      const prev = String(me['iaPrevMsg:-KK4:visita'] || '');
      ok(/Ahorita/.test(borrador) && !/Ahorita/.test(r.js.final.texto) && prev.includes(r.js.final.texto.slice(20, 90)) && !/Ahorita/.test(prev) && !/Ahorita/i.test(me['iaVar:ficha'] || ''),
        'corregida en la misma petición: el previo y la variedad guardan lo que se entrega; «gemini» sigue siendo la 1ª vuelta (el borrador), para el diagnóstico', prev.slice(0, 120));
      guardar(st, r.js);
      mandar(st, cliK, '-KK4', r.js.final.texto, aLas(1, 15) + 60e3);
      const s = await pedir(crudoDe({ cliente: cliK, clave: '-KK4', ahora: aLas(1, 15) + 40 * 60e3, store: st }), { solo_prompt: true });
      ok(s.js.gestor.tipoAngel === 'seguimiento' && /## Redacciones anteriores de este caso/.test(s.js.systemPrompt) && !/Ahorita/.test(s.js.systemPrompt), 'el seguimiento conserva el texto corregido en las redacciones anteriores, sin atribuir envío a un borrador');
      const st2 = { ...st, 'iaPrevMsg:-KK4:visita': borrador };
      const s2 = await pedir(crudoDe({ cliente: cliK, clave: '-KK4', ahora: aLas(1, 15) + 40 * 60e3, store: st2 }), { solo_prompt: true });
      negativa(/Ahorita/.test(s2.js.systemPrompt), 'con el borrador en la memoria (la v459), el seguimiento lo enseñaba como su mensaje anterior');
      // El seguimiento: sin repetir cuenta ni monto, sin plática.
      ok(/No repitas su cuenta ni su atraso: ya van en tu mensaje de hace \d+ min/.test(s.js.systemPrompt) && /lo tuyo fue un mensaje, no una plática/.test(s.js.systemPrompt) && s.js.gestor.prohibir.some(x => /no consta una conversación ni un acuerdo/.test(x.txt)),
        'el seguimiento: «No repitas su cuenta ni su atraso» (de sus 30, ninguno trae la cuenta) y «lo tuyo fue un mensaje, no una plática», con la regla en la revisión');
    }
    // K12 · El motivo del respaldo dice qué la tumbó.
    {
      const r = await pedir(crudoDe({ cliente: cliK, clave: '-KK5', ahora: aLas(1, 15) }), { final: true }, 'mal');
      const diag = (r.js.diagnostico || '').match(/ángulo:.*$/m)?.[0] || '';
      ok(r.js.modelo === 'banco' && /porque: la revisión no pasó \((?:cifras|gestor): [^)]{15,}/.test(diag), 'el respaldo dice qué la tumbó, no solo el id de la regla (CLAUDE.md §8)', diag.slice(0, 260));
    }
    // K13 · La entrada rotada y los ejemplos repartidos entre clientes (40 del día, con la memoria de todos).
    {
      const comun = {};
      const ents = [], segs = [], veces = {};
      for (let i = 0; i < 40; i++) {
        const c = clienteDe(i % 2 ? 'GARCIA' : ['ISRAEL MARTINEZ SOTO', 'MARIA GUADALUPE TORRES LUNA', 'JUAN PEREZ LOPEZ'][i % 3], '#01-01-0' + (8700 + i) + '-00' + (72000 + i), '83456' + String(60000 + i));
        const st = { 'iaVar:ficha': comun['iaVar:ficha'] };
        const r = await pedir(crudoDe({ cliente: c, clave: '-KE' + i, ahora: aLas(3, 9) + i * 9 * 60e3, store: st }));
        if (r.js.memoriaEscrita && r.js.memoriaEscrita['iaVar:ficha']) comun['iaVar:ficha'] = r.js.memoriaEscrita['iaVar:ficha'];
        ents.push((r.js.systemPrompt.match(/Empieza así, tal cual \([^)]*\): «(.+)»$/m) || [])[1] || '');
        for (const id of r.js.gestor.ejemplos) veces[id] = (veces[id] || 0) + 1;
      }
      const formas = ents.map(t => E.formaDeApertura(t));
      const hola = ents.filter(t => /^Hola/.test(t)).length;
      let seguidas = 0;
      for (let i = 2; i < formas.length; i++) if (formas[i].s === formas[i - 1].s && formas[i].s === formas[i - 2].s) seguidas++;
      // (v481 · Sin la entrada «¿Cómo está?» —SIN_COMO_ESTA_V481— las de «Hola» pesan más: hasta 31 de 40.)
      ok(ents.every(Boolean) && hola >= 12 && hola <= (P.SIN_COMO_ESTA_V481 ? 31 : 28) && new Set(formas.map(f => f.s)).size >= 4 && new Set(formas.map(f => f.p)).size >= 3 && !seguidas,
        `40 clientes del día: la entrada con «Hola» en ${hola} (Angel, la mitad), ${new Set(formas.map(f => f.s)).size} formas de saludo y ${new Set(formas.map(f => f.p)).size} de presentación, nunca tres seguidas iguales (en la fase real 1, ninguna con «Hola»)`,
        ents.slice(0, 6).join(' | '));
      const maxV = Math.max(...Object.values(veces));
      ok(maxV <= 6 && Object.keys(veces).length >= 26, `40 clientes del día (la mitad sin nombre seguro): cada ejemplo a lo más ${maxV} veces en 120 lugares (${Object.keys(veces).length} distintos; en la fase real 1, p06 salió 12 veces en 34)`, JSON.stringify(veces));
      // Sin la memoria de todos (cada cliente por su lado): se amontonan.
      const vecesSolo = {};
      for (let i = 0; i < 40; i++) {
        const c = clienteDe(i % 2 ? 'GARCIA' : ['ISRAEL MARTINEZ SOTO', 'MARIA GUADALUPE TORRES LUNA', 'JUAN PEREZ LOPEZ'][i % 3], '#01-01-0' + (8700 + i) + '-00' + (72000 + i), '83456' + String(60000 + i));
        const js = (await pedir(crudoDe({ cliente: c, clave: '-KF' + i, ahora: aLas(3, 9) + i * 9 * 60e3 }), { solo_prompt: true })).js;
        for (const id of js.gestor.ejemplos) vecesSolo[id] = (vecesSolo[id] || 0) + 1;
      }
      negativa(Math.max(...Object.values(vecesSolo)) > maxV, `sin los ejemplos recientes de todos (cada cliente con su semilla, la r2), uno se amontona: ${Math.max(...Object.values(vecesSolo))} veces`, JSON.stringify(vecesSolo));
      // Los seguimientos: la entrada sin presentación y casi siempre sin nombre.
      for (let i = 0; i < 10; i++) {
        const c = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-0' + (8800 + i) + '-00' + (73000 + i), '83457' + String(60000 + i));
        const st = {};
        mandar(st, c, '-KS' + i, `Buenos días, señor Israel. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta *${B.cuentaComoAngel(c.numCliente)}* tiene *$1,533 de atraso*.`, aLas(4, 9));
        const js = (await pedir(crudoDe({ cliente: c, clave: '-KS' + i, ahora: aLas(4, 9) + 45 * 60e3, store: st }), { solo_prompt: true })).js;
        segs.push({ tipo: js.gestor.tipoAngel, e: (js.systemPrompt.match(/Empieza así, tal cual \([^)]*\): «(.+)»$/m) || [])[1] || '' });
      }
      ok(segs.every(x => x.tipo === 'seguimiento' && x.e && !/Banco Azteca/.test(x.e)) && segs.filter(x => /Israel/.test(x.e)).length <= 5,
        `los seguimientos: la entrada es solo el saludo (sin presentarse) y casi siempre sin el nombre (${segs.filter(x => /Israel/.test(x.e)).length} de 10 con él)`, segs.map(x => x.e).join(' | '));
    }
  }
}

// ── L · r4: LO DE LA FASE REAL 2 ───────────────────────────────────────
// En la fase real 2 (36 mensajes), 4 de los 5 respaldos y los 2 marcados
// salieron de la corrección: decía el nombre de la regla y no lo que casó
// («de inmediato» en d10, d14 y d26; «, por lo que» en r10 y r12), y con el
// calco de un ejemplo pedía «cambia SOLO lo marcado y deja lo demás» (d27
// salió 100 % p11 en las tres vueltas; d03 al banco con 55 %). Y la oferta
// del PAX con «dígame si cuenta con alguna cantidad», que el Formato sugería
// (d19).
if (E.IA_CON_EJEMPLOS) {
  console.log('\nL · r4: lo de la fase real 2 (la corrección dice qué casó, el calco se reescribe entero, la oferta sin «alguna cantidad»)');
  const cliL = clienteDe('ROBERTO CARLOS MENDEZ SOTO', '#01-01-08624-0081555', '8345550177');
  // L1 · «de inmediato»: la corrección lo cita y la regla dice lo que NO va.
  {
    CAPTURA.length = 0;
    // v464 · Con REPARAR_ANGEL, «de inmediato» lo quita el código sin la 2ª
    // vuelta: la cita de lo que casó se prueba con «trámite» (sin cambio seguro).
    const r = await pedir(crudoDe({ cliente: cliL, clave: '-KL1', ahora: aLas(1, 15) }), { final: true }, P.REPARAR_ANGEL ? 'tramite' : 'inmediato');
    const seg = CAPTURA[1] || '';
    const casoL = P.REPARAR_ANGEL ? '«trámite»' : '«de inmediato»';
    const dice = t => new RegExp('Eso no va: palabras que él no usa \\(«checar»[^)]*«de inmediato»[^)]*\\): quítalas o di «revisar», «dígame», pasar a recibir su (?:abono|pago) \\(en tu mensaje: ' + casoL + '\\)').test(t);
    ok(r.llamadas === 2 && r.js.final.revision.ok && r.js.modelo !== 'banco' && dice(seg),
      'un «de inmediato» (d10, d14, d26): la corrección dice qué no va y lo que casó («en tu mensaje: «de inmediato»»), y la 2ª vuelta pasa sin el banco', seg.slice(seg.indexOf('[CORRECCIÓN'), seg.indexOf('[CORRECCIÓN') + 420));
    negativa(!dice('Eso no va: eso no lo dice él: «revisar», «dígame», pasar a recibir su abono.'), 'con la corrección de la r3 (sin lo que casó, con «revisar» y «dígame» como si no fueran), la prueba de arriba sale rojo');
    if (P.REPARAR_ANGEL) {
      const ri = await pedir(crudoDe({ cliente: cliL, clave: '-KL1b', ahora: aLas(1, 15) }), { final: true }, 'inmediato');
      ok(ri.llamadas === 1 && ri.js.final.revision.ok && ri.js.modelo !== 'banco' && !/de inmediato/i.test(ri.js.final.texto),
        'v464: «de inmediato» lo quita el código, sin la 2ª vuelta del modelo (1 llamada)', `${ri.llamadas} · ${JSON.stringify(ri.js.final.reparo)}`);
    }
  }
  // L2 · El recado con «, por lo que»: la corrección lo cita; la v459 (v < 3), igual que siempre.
  {
    CAPTURA.length = 0;
    const r = await pedir(crudoRecado({ clave: '-KL2', hoja: { refTel: '8341112290' }, ahora: aLas(1, 15) }), { final: true }, 'porloque');
    const seg = CAPTURA[1] || '';
    const dice = t => /Eso no lo dice él: «por lo que» — giros de escrito/.test(t);
    ok(r.llamadas === 2 && r.js.final.revision.ok && r.js.modelo !== 'banco-recado' && dice(seg),
      'el recado con «, por lo que» (r10, r12): la corrección cita «por lo que» y la 2ª vuelta pasa sin el banco de recados', seg.slice(seg.indexOf('[CORRECCIÓN'), seg.indexOf('[CORRECCIÓN') + 300));
    negativa(!dice('Eso no lo dice él: giros de escrito (como en WhatsApp: «lo que esté en sus posibilidades está bien», «si tiene oportunidad de…», «me platica»).'), 'con la corrección de la r3 (el nombre de la regla sin lo que casó), la prueba de arriba sale rojo');
    const base = RB.renderRecado(PR_('f01'), D_R).replace(/\.\s+(?=¿|Si\s)/, ', por lo que le escribo. ');
    const gF = gestorRecado(D_R, 'favor', 'normal', 'ANDREA ALVAREZ LUCAS');
    const v3 = revisarR(base, E_R, gF), v2 = revisarR(base, E_R, { ...gF, v: 2 });
    const det = gr => gr.criticos.map(x => x.detalle).join(' | ');
    ok(/«por lo que» — giros de escrito/.test(det(v3)) && /giros de escrito/.test(det(v2)) && !/«por lo que»/.test(det(v2)),
      'la cita va solo con los ejemplos (v 3); la revisión de la v459 (v < 3) dice lo mismo que siempre', det(v3).slice(0, 160) + ' ‖ ' + det(v2).slice(0, 160));
  }
  // L3 · El calco: la 2ª vuelta lo reescribe entero (no «cambia SOLO lo marcado»); la 3ª, distinto.
  {
    CAPTURA.length = 0;
    const r = await pedir(crudoDe({ cliente: cliL, clave: '-KL3', ahora: aLas(1, 15) }), { final: true }, 'calco');
    const seg = CAPTURA[1] || '';
    ok(r.llamadas === 2 && r.js.final.revision.ok && /Es casi el Ejemplo \d/.test(seg) && /Tu intento fue este:\n«[^»]+»\nEs casi un ejemplo: escríbelo de nuevo, completo, con tu manera y otras frases\./.test(seg) && !/Cambia SOLO/.test(seg),
      'el calco de un ejemplo (d27 100 % p11, d03 55 %): la 2ª vuelta ve su intento y lo escribe de nuevo, completo, con palabras sencillas (sin «cambia SOLO lo marcado y deja lo demás»)', seg.slice(-420));
    CAPTURA.length = 0;
    const r3 = await pedir(crudoDe({ cliente: cliL, clave: '-KL4', ahora: aLas(1, 15) }), { final: true }, 'calco-siempre');
    const ter = CAPTURA[2] || '';
    const diag = (r3.js.diagnostico || '').match(/ángulo:.*$/m)?.[0] || '';
    // v464 · Con REPARAR_ANGEL (prompt-gestor.mjs) el calco es de forma: tras las
    // tres vueltas sale el de la IA con el aviso que lo dice (cobro-v464.mjs);
    // apagado, el banco de respaldo, como en la v461.
    const f3 = r3.js.final || {};
    const relajado = String((f3.reparo && f3.reparo.relajado) || '');
    const dicho = P.REPARAR_ANGEL ? relajado : diag;
    ok(r3.llamadas === 3 && /Tu intento anterior volvió a fallar\. Escríbelo distinto, sin repetir sus palabras:/.test(ter) && /Con palabras sencillas de todos los días/.test(ter) && !/Cambia SOLO/.test(ter)
       && (P.REPARAR_ANGEL ? r3.js.modelo !== 'banco' && f3.revision && f3.revision.ok && /Es casi el Ejemplo/.test(relajado)
                           : r3.js.modelo === 'banco' && /porque: la revisión no pasó \(gestor: Es casi el Ejemplo/.test(diag)),
      P.REPARAR_ANGEL ? 'si las tres calcan: la 3ª le pide escribirlo distinto (no «cambia SOLO»), y sale el de la IA con el aviso de que calca (v464: es de forma; apagado, el banco)'
                      : 'si las tres calcan: la 3ª le pide escribirlo distinto (no «cambia SOLO»), y de día va el banco de respaldo, que dice que fue el calco', ter.slice(-300) + ' · ' + (P.REPARAR_ANGEL ? relajado : diag).slice(0, 160));
    ok(AP.CALCO_CORRECCION_RX.test(dicho) && AP.CALCO_CORRECCION_RX.test(ter), 'la frase con que la corrección reconoce el calco casa la que escribe calcoCritico («Es casi el Ejemplo N …»)', dicho.slice(0, 120));
    negativa(!AP.CALCO_CORRECCION_RX.test('Se parece al Ejemplo 1 (100 % de sus frases)'), 'si calcoCritico cambia su frase, la corrección del calco deja de reconocerla (la prueba de la 2ª vuelta sale rojo)');
  }
  // L4 · La oferta del PAX: el Formato no sugiere «alguna cantidad» (no se
  // prohíbe: sus ejemplos la traen; la matriz de C lo comprueba con el sugerido).
  {
    const OF = 'Hoy regulariza con $1,210 y con eso cubre tu atraso al día de hoy y tu próximo pago semanal también queda cubierto.';
    const con = (await pedir(crudoDe({ cliente: cliL, clave: '-KL6', hoja: { oferta: OF }, ahora: aLas(1, 10) }), { solo_prompt: true })).js;
    const sin = (await pedir(crudoDe({ cliente: cliL, clave: '-KL7', ahora: aLas(1, 10) }), { solo_prompt: true })).js;
    const sinSugerir = sys => !/«alguna cantidad»/.test(String(sys));
    ok(con.gestor.forma === 'angel' && sinSugerir(con.systemPrompt) && /«revisar» \(no «checar»\)/.test(con.systemPrompt),
      'con la oferta del PAX (d19): el Formato ya no le sugiere «alguna cantidad» (lo que pide es lo autorizado); lo demás del Formato sigue', String(con.gestor.forma));
    // (v466 · Con PIDE_REQUERIDO ya no la sugiere nunca: lo que pide es su pago.)
    if (P.PIDE_REQUERIDO) ok(sinSugerir(sin.systemPrompt), 'sin oferta tampoco la sugiere (v466: lo que pide es su pago)');
    else negativa(!sinSugerir(sin.systemPrompt), 'sin oferta el Formato sí la sugiere (la prueba de arriba distingue)');
  }
}

console.log(`\n════ comprobaciones: ${comprobaciones} · PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);

