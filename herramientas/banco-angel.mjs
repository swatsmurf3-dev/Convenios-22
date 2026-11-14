// ─────────────────────────────────────────────────────────────────────
// banco-angel.mjs — el banco de Angel (v432), sin red y sin modelo.
//
// netlify/lib/banco-angel.mjs guarda los 60 mensajes que Angel mandó el 4-oct
// (herramientas/banco-angel-ejemplos.md, su archivo tal cual) como plantillas,
// y armar-prompt (modo final) los entrega sin llamar a Gemini cuando aplica.
// Esto comprueba:
//   A · fidelidad: cada plantilla, con el cliente de su ejemplo y en la tarde,
//       da su texto EXACTO con sus dos cambios y ningún otro: «gestor de
//       cobranza de Banco Azteca» en la presentación de los primeros mensajes
//       y la cuenta y el monto en negritas de WhatsApp (*…*), con el tramo que
//       él marcó (sus demás ** se quitan); y lo que se adapta al cliente: las
//       diez de la cuenta sin nombre lo nombran en el saludo («Buenas tardes,
//       señor Israel.», solo cambia el saludo), p08 y p20 al señor con su
//       trato, p07, p14 y p21 a cualquier hora
//   B · el render de las 60 × hombre / mujer / sin nombre / nombre sin trato /
//       cliente que se llama Ángel × mañana / tarde × tres gestores (de noche
//       no hay banco: sus textos son del recorrido de la tarde): sin huecos
//       sueltos, sin concordancia mala, la cuenta y el monto exactos y en
//       negritas, solo las cifras del caso, nunca «Controla», «gestor de
//       cobranza de Banco Azteca» en todo primer mensaje, el gestor del crudo,
//       el saludo y la despedida de la hora, la huella que la reconoce, con
//       nombre seguro su nombre en el saludo y al señor su trato; las
//       etiquetas de hora («estoy por comenzar» a cualquier hora, «ya estoy
//       por terminar» y «Antes de terminar mi recorrido de hoy» solo en la
//       tarde, «hace un momento» 90 minutos, «hace rato» 4 horas); el nombre
//       dudoso sin trato (una palabra, una abreviatura, también pegada:
//       «MA.DE JESUS») y el inseguro (la pila puede ser apellido: «DEL ANGEL
//       HERNANDEZ MARIA», «… ANGEL MARIA», «ANGEL MARTHA LOPEZ»)
//   C · la selección por el handler real (con la memoria que escribe): 30 días
//       seguidos al mismo cliente sin repetir hasta agotar, 5 regeneraciones
//       distintas, el seguimiento solo si HOY ya se le mandó esta cuenta, no
//       contestó, no llegó después la cuenta del otro crédito del mismo
//       teléfono y pasaron 20 minutos (regresar de WhatsApp sin enviar da otro
//       primer mensaje), «hace un momento» solo si de verdad fue hace poco, la
//       vuelta que sobrevive a los mensajes por el modelo (y se rehace si se
//       borró), 40 clientes el mismo día con arranques distintos, el nombre del
//       cliente (y el resto de uno de tres palabras) fuera de la memoria de
//       todos, «MA. DE JESUS» sin nombre, el alcance (dentro y fuera, la
//       noche), solo_prompt («BANCO · id»), el error que cae a la v431, el
//       reparto parejo del orden, la última de otro cliente que no reinicia la
//       vuelta, la cartera usada (300 clientes, 8 semanas) y 30 mensajes a cada
//       uno de 60 clientes (la misma primera frase seguida casi nunca, tres
//       nunca, ninguna vuelta reiniciada sin agotar); regenerar no gasta la
//       vuelta (60 días con tres generaciones al día), la vuelta nueva no
//       empieza con una de las últimas que recibió (90 días: con trato, sin
//       nombre y solo con nombre) y la otra cuenta del teléfono escrita como
//       sea (2-2-5-8, 20 cifras, otros guiones; traeLaCuenta compara la cuenta
//       completa); el otro crédito por la v431 sin su cuenta (primer mensaje);
//       90 días regenerando (ninguna regeneración con el mismo texto que la
//       anterior habiendo otra); 50 clientes nuevos el mismo día (ninguna
//       plantilla amontonada); «DEL ANGEL HERNANDEZ MARIA» y «MA.DE JESUS» sin
//       nombre
//   D · pruebas negativas plantadas (un hueco suelto, «señorita» con
//       «localizarle», una serie que repite, una palabra cambiada, el monto sin
//       negritas, un texto de la tarde de noche, «hace un momento» diez horas
//       después, un seguimiento sin la cuenta al otro crédito del teléfono, el
//       mismo arranque dos veces al mismo cliente, la misma primera frase con
//       otro arranque, el orden viejo sesgado, el nombre y «NOMBRE Lourdes» en
//       la memoria de todos, el seguimiento debajo del otro crédito con la
//       decisión anterior, el seguimiento a los 2 minutos sin el tope, la
//       vuelta reiniciada con una pendiente, p03 sin el nombre a quien lo
//       tiene, «Hola, Israel, …» al señor, p07 solo en la mañana, la vuelta
//       vieja que gasta lo regenerado, la vuelta reiniciada sin el orden, la
//       búsqueda vieja de la otra cuenta, «señor Angel» a «DEL ANGEL HERNANDEZ
//       MARIA» y «Hola, Jesus» a «MA.DE JESUS», la traeLaCuenta vieja con
//       «01-01-08624-00718160», el seguimiento debajo de la v431 sin cuenta, el
//       mismo texto al regenerar, p07 amontonado con el filtro sin mínimo…):
//       las revisiones TIENEN que salir rojo
//   E · el interruptor: con CONVAU_BANCO=apagado ningún mensaje sale del banco
//       y lo que está fuera de su alcance sale igual encendido que apagado,
//       byte por byte (salvo la palanca «banco-ya:» que el camino del modelo
//       arrastra con el banco encendido). Con la historia de git (sin
//       --sin-historia), además: apagado = la v431 byte por byte (la versión
//       anterior al banco)
//
// Uso: node herramientas/banco-angel.mjs [--sin-historia]   (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
// v510: el cobro al deudor lo escribe el prompt maestro (netlify/lib/prompt-maestro.mjs,
// con su paso: herramientas/prompt-maestro.mjs). Esto prueba el motor de la v509, que sigue
// escribiendo las demás formas y es el del interruptor apagado (los procesos hijos lo heredan).
process.env.CONVAU_MAESTRO = 'apagado';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;
process.env.GEMINI_API_KEY = 'sin-red';
delete process.env.CONVAU_PROMPT_V3;
// v457: el recado de la matriz (fuera del alcance de este banco) lo escribiría
// el banco de recados, que tiene su paso (recados-banco.mjs); aquí, como en la
// v431, por el modelo (la matriz en otro proceso hereda esto).
process.env.CONVAU_RECADOS = 'apagado';
// v460: con los ejemplos de Angel el banco es el RESPALDO de la IA (sale solo
// si el modelo falla). Esto prueba el banco como lo entrega armar-prompt con
// IA_CON_EJEMPLOS apagado (primero, sin modelo: la v459), que es la misma
// selección; el banco de respaldo (429, aborto, revisión que no pasa…) lo
// prueba herramientas/ejemplos-angel.mjs (D). La matriz en otro proceso hereda esto.
process.env.CONVAU_EJEMPLOS = 'apagado';

// ── Lo común: el reloj, el modelo simulado, el crudo ──────────────────
async function conReloj(fijo, fn) {
  const R = Date;
  globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [fijo])); } static now() { return fijo; } };
  try { return await fn(); } finally { globalThis.Date = R; }
}
// El azar sembrado (armarCobranza sortea): encendido y apagado ven lo mismo.
function sembrarAzar(semilla) {
  let a = semilla >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let llamadasModelo = 0;
function huella(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
function modeloSimulado() {
  globalThis.fetch = async (url, init) => {
    llamadasModelo++;
    const body = JSON.parse(init.body);
    const sys = ((body.systemInstruction && body.systemInstruction.parts) || []).map(p => p.text).join('\n');
    const texto = `Hola, buenas tardes. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Le escribo por su cuenta (${huella(sys)}). Quedo pendiente, muchas gracias.`;
    const j = { candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: 'simulado' };
    return { ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) };
  };
}
const T0 = Date.parse('2026-10-05T06:00:00Z');   // lunes 5-oct, 0:00 en Monterrey
const aLas = (dia, hora) => T0 + (dia * 24 + hora) * 3600e3;
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'deudor', cifra: 'requerido',
               contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '1533', atraso: '', pagoSugerido: '', refTel: '', refNombre: '', refContexto: '' };
const clienteDe = (nombre, cuenta, tel) => ({ nombre, numCliente: cuenta, diaPago: 'Martes', cuotaSemanal: 450, numeroPagos: 52, pagosRealizados: 20,
                                              tipo: '', fechaInicio: '2026-01-05', calidadPagoManual: 'regular', ...(tel ? { telefono: tel } : {}) });
function claveHist(cliente, clave) { const t = String(cliente.telefono || '').replace(/\D/g, '').slice(-10); return t.length === 10 ? 'tel:' + t : clave; }
function crudoDe({ cliente, clave, hoja = {}, gestor = 'Angel Ubaldo', ahora, store, compromisos = {} }) {
  const h = { ...HOJA, ...hoja };
  const ref10 = String(h.refTel || '').replace(/\D/g, '').slice(-10);
  const claves = [`iaPrevMsg:${clave}:${h.etapa}`, `iaHistorial:${h.relacion === 'referencia' ? (ref10.length === 10 ? 'tel:' + ref10 : '') : claveHist(cliente, clave)}`,
                  `iaPalancas:${h.relacion === 'referencia' ? 'recado' : clave}`, `iaVar:${h.relacion === 'referencia' ? 'recado' : 'ficha'}`].filter(k => !k.endsWith(':'));
  return { v: 1, tipo: 'cobranza', cliente, clave, hoja: h, gestor: { nombre: gestor, telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey', ahora },
           memoria: Object.fromEntries(claves.map(k => [k, store[k] ?? null])), compromisos, build: 'banco-angel' };
}
async function pedir(handler, crudo, extra = { final: true }) {
  const r = await conReloj(crudo.gestor.ahora, () => handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, ...extra }) }));
  return { status: r.statusCode, body: r.body, js: JSON.parse(r.body) };
}
function guardar(store, js) { for (const [k, v] of Object.entries(js.memoriaEscrita || {})) { if (v == null) delete store[k]; else store[k] = String(v); } }

// ── E · la matriz que se corre en un proceso aparte (encendido, apagado, v431) ──
// Cada caso: un crudo con su memoria. Se responde una línea JSON por caso.
function casosDeLaMatriz() {
  const C = [
    clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099'),
    clienteDe('MARIA GUADALUPE TORRES LUNA', '01-01-09305-2910099', '8345550100'),
    clienteDe('XIUHTEC OCELOTL QUAUH', '0109088060013999', ''),
  ];
  const fuera = [
    { tono: 'alta' }, { extension: 'corto' }, { contexto: 'No me contestó la última vez' }, { oferta: 'Liquida con $3,500 hasta el 10 de octubre' },
    { cifra: 'sugerido', pagoSugerido: '600' }, { solucion: 'parcial' }, { lineas: '4' }, { telContacto: '8341234567' }, { montoManual: '' },
    { monto: false }, { relacion: 'referencia', refTel: '8341112233', refNombre: 'Rosa', refContexto: 'es su hermana' }, { etapa: 'dialogo' }, { etapa: 'notificacion' },
  ];
  const dentro = [{}, { tono: 'suave' }, { extension: 'detallado' }, { etapa: 'seguimiento' }, { tono: 'suave', extension: 'detallado', etapa: 'seguimiento' }];
  const casos = [];
  let n = 0;
  for (const c of C) for (const h of [9, 17, 20]) for (const hoja of [...dentro, ...fuera]) {
    casos.push({ id: 'm' + (n++), cliente: c, clave: '-K' + n, hoja, ahora: aLas(1, h), dentro: dentro.includes(hoja) && h < 19, extra: { final: true } });
  }
  // Con memoria: palancas de la v431 y del banco, un mensaje enviado hoy, un previo.
  const memorias = [
    { 'iaPalancas:-Kmem': JSON.stringify([['gestor:recorrido', 'gestor-cierre:c2'], ['banco:p03', 'banco-ya:p03']]) },
    { 'iaHistorial:tel:8345550099': JSON.stringify([{ quien: 'gestor', texto: 'Buenas tardes, señor Israel. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy me corresponde trabajar por su zona y algo más.', fecha: aLas(1, 10) }]) },
    { 'iaPrevMsg:-Kmem:visita': 'Hola, buenas tardes, señor Israel. Mi nombre es Angel Ubaldo, gestor de cobranza de Banco Azteca. Su cuenta tiene un atraso.',
      'iaVar:ficha': JSON.stringify({ a: ['Buenas tardes, señorita NOMBRE. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy voy a estar trabajando por su zona y, mie'], c: [] }) },
  ];
  for (const mem of memorias) for (const hoja of [{}, { tono: 'alta' }]) casos.push({ id: 'm' + (n++), cliente: C[0], clave: '-Kmem', hoja, ahora: aLas(1, 12), dentro: !hoja.tono, mem, extra: { final: true } });
  // solo_prompt y la llamada sin `final` (los APK viejos).
  for (const extra of [{ solo_prompt: true }, { solo_prompt: true, final: true }, {}]) for (const hoja of [{}, { extension: 'corto' }])
    casos.push({ id: 'm' + (n++), cliente: C[1], clave: '-Kx', hoja, ahora: aLas(2, 16), dentro: !hoja.extension && !!(extra.solo_prompt || extra.final), extra });
  // Una promesa incumplida (compromisos): fuera del banco.
  casos.push({ id: 'm' + (n++), cliente: C[0], clave: '-Kac', hoja: {}, ahora: aLas(3, 11), dentro: false, extra: { final: true },
               compromisos: { a1: { clienteKey: '-Kac', fecha: '2026-10-06', tipo: 'pago', monto: 500, estado: 'incumplido' } } });
  return casos;
}
async function correrMatriz(raiz) {
  sembrarAzar(432);
  modeloSimulado();
  const { handler } = await import(de(raiz, 'netlify/functions/armar-prompt.mjs'));
  for (const k of casosDeLaMatriz()) {
    const store = { ...(k.mem || {}) };
    const crudo = crudoDe({ cliente: k.cliente, clave: k.clave, hoja: k.hoja, ahora: k.ahora, store, compromisos: k.compromisos || {} });
    sembrarAzar(huella(k.id));
    const r = await pedir(handler, crudo, k.extra);
    process.stdout.write(JSON.stringify({ id: k.id, dentro: k.dentro, status: r.status, modelo: r.js.modelo || '', body: r.body }) + '\n');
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
const { variedadConTextoIA } = await import(de(RAIZ, 'www/ia-entrada.js'));
const { agregarTurnoIA } = await import(de(RAIZ, 'www/ia-salida.js'));
modeloSimulado();
const { handler } = await import(de(RAIZ, 'netlify/functions/armar-prompt.mjs'));

let problemas = 0, comprobaciones = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));

// Con el banco apagado (el interruptor en false, o CONVAU_BANCO=apagado) se
// prueban las plantillas, la revisión y el interruptor; la selección no (C).
const ENCENDIDO = B.BANCO_ANGEL;
// v466 · Con PIDE_REQUERIDO salen sus 60 sin la zona ni el parcial (PLANTILLAS_V466);
// v477 · con CIERRE_V477, además sin la visita pegada a lo que pide (PLANTILLAS_V477).
const V477 = !!B.PLANTILLAS_V477 && B.PLANTILLAS === B.PLANTILLAS_V477;
const V466 = B.PLANTILLAS === B.PLANTILLAS_V466 || V477;
if (!ENCENDIDO) console.log('· BANCO_ANGEL está apagado en este proceso: se prueban las plantillas, la revisión y el interruptor; la selección (C) se omite.');

// ── A · FIDELIDAD ─────────────────────────────────────────────────────
console.log('\nA · fidelidad: sus 60 textos con sus dos cambios y ningún otro');
function ejemplosDeAngel() {
  // v466 · Con PIDE_REQUERIDO, sus 60 sin la zona ni el parcial (su archivo de la v466).
  const md = readFileSync(join(RAIZ, V477 ? 'herramientas/banco-angel-ejemplos-v477.md' : B.PLANTILLAS === B.PLANTILLAS_V466 ? 'herramientas/banco-angel-ejemplos-v466.md' : 'herramientas/banco-angel-ejemplos.md'), 'utf8');
  const out = []; let sec = null, cur = null;
  for (const l of md.split('\n')) {
    if (/^# Primeros/.test(l)) { sec = 'p'; continue; }
    if (/^# Segundos/.test(l)) { sec = 's'; continue; }
    const h = l.match(/^## (\d+)\. (.*)$/);
    if (h) { cur = { id: sec + String(h[1]).padStart(2, '0'), titulo: h[2], texto: '' }; out.push(cur); continue; }
    if (cur && l.trim()) cur.texto += (cur.texto ? ' ' : '') + l.trim();
  }
  return out;
}
// Sus dos cambios, aplicados a SU texto (independiente de las plantillas).
const PRESENTACIONES = [
  [/Soy (Angel Ubaldo|Angel), de Banco Azteca\./, 'Soy $1, gestor de cobranza de Banco Azteca.'],
  [/Le (habla|escribe) Angel Ubaldo, de Banco Azteca\./, 'Le $1 Angel Ubaldo, gestor de cobranza de Banco Azteca.'],
  [/Mi nombre es Angel Ubaldo, soy de Banco Azteca\./, 'Mi nombre es Angel Ubaldo, soy gestor de cobranza de Banco Azteca.'],
];
function conSusCambios(texto) {
  let t = texto.replace(/\*\*(.+?)\*\*/g, (m, x) => (/#\d|\$\d/.test(x) ? '*' + x + '*' : x));
  let cambios = 0;
  for (const [rx, a] of PRESENTACIONES) if (rx.test(t)) { t = t.replace(rx, a); cambios++; }
  return { t, cambios };
}
const datosDeEjemplo = p => ({ ...B.CLIENTES_DE_EJEMPLO[p.ej], franja: 'tarde', anteriorHoy: true, yo: 'Angel Ubaldo', yoPila: 'Angel' });
const EJ = ejemplosDeAngel();
ok(EJ.length === 60 && B.PLANTILLAS.length === 60, `60 ejemplos en su archivo y 60 plantillas (${EJ.length} · ${B.PLANTILLAS.length})`);
ok(B.PLANTILLAS.map(p => p.id).join() === EJ.map(e => e.id).join(), 'las plantillas van en el orden de su archivo');
let fieles = 0;
const infieles = [];
for (const e of EJ) {
  const p = B.PLANTILLAS.find(x => x.id === e.id);
  if (!p) { infieles.push(e.id + ' sin plantilla'); continue; }
  const { t: esperado, cambios } = conSusCambios(e.texto);
  const c = B.CLIENTES_DE_EJEMPLO[p.ej];
  // El cliente de la plantilla es el de su ejemplo (el título lo dice; los de seguimiento genéricos no traen cliente).
  const tituloCuadra = e.id[0] === 'p' ? e.titulo.includes(c.cuenta) && e.titulo.includes(B.dineroBanco(c.monto)) && (!c.nombre || e.titulo.includes(c.nombre))
    : (!/[$#]|Judith|Juan/.test(e.titulo) || (e.titulo.includes(B.dineroBanco(c.monto)) && (!c.nombre || e.titulo.includes(c.nombre))));
  let armado = '';
  try { armado = B.renderPlantilla(p, datosDeEjemplo(p)); } catch (err) { armado = 'ERROR ' + err.message; }
  const unCambio = e.id[0] === 'p' ? cambios === 1 : cambios === 0;
  if (armado === esperado && unCambio && tituloCuadra) fieles++;
  else {
    let i = 0; while (i < armado.length && armado[i] === esperado[i]) i++;
    infieles.push(`${e.id}${unCambio ? '' : ' (cambios de presentación: ' + cambios + ')'}${tituloCuadra ? '' : ' (cliente distinto al del título)'} en «…${esperado.slice(Math.max(0, i - 25), i + 25)}…» vs «…${armado.slice(Math.max(0, i - 25), i + 25)}…»`);
  }
}
ok(fieles === 60, `las 60 reproducen su texto exacto con sus dos cambios (${fieles}/60)`, infieles.slice(0, 4).join(' | '));
// Y los dos cambios están: «gestor de cobranza» en los 30 primeros, negritas solo en cuenta y monto.
const armadosA = B.PLANTILLAS.map(p => ({ p, t: B.renderPlantilla(p, datosDeEjemplo(p)) }));
ok(armadosA.filter(x => x.p.tipo === 'primer').every(x => x.t.includes('gestor de cobranza de Banco Azteca.')) && armadosA.filter(x => x.p.tipo === 'seguimiento').every(x => !x.t.includes('gestor de cobranza')),
  'cambio 1: «gestor de cobranza de Banco Azteca» en los 30 primeros y en ningún seguimiento');
const negritas = t => [...t.matchAll(/\*([^*\s](?:[^*]*[^*\s])?)\*/g)].map(m => m[1]);
ok(armadosA.every(({ p, t }) => { const c = B.CLIENTES_DE_EJEMPLO[p.ej]; const n = negritas(t); return n.every(s => s === c.cuenta || s.startsWith(B.dineroBanco(c.monto))) && (p.tipo !== 'primer' || (n.includes(c.cuenta) && n.some(s => s.startsWith(B.dineroBanco(c.monto))))); }),
  'cambio 2: en negritas *…* solo la cuenta y el monto (en todo primer mensaje, los dos), la despedida en texto plano');

// ── B · EL RENDER EN TODA LA MATRIZ ───────────────────────────────────
console.log('\nB · render: 60 plantillas × 5 clientes × mañana y tarde × 3 gestores (de noche no hay banco)');
const CLIENTES_B = {
  hombre: { trato: 'señor', nombre: 'Israel', cuenta: '#01-01-08624-0081426', monto: 1533 },
  mujer: { trato: 'señorita', nombre: 'Maria Guadalupe', cuenta: '#01-01-09305-2910099', monto: 12480 },
  sinNombre: { trato: '', nombre: '', cuenta: '#01-09-08806-0013999', monto: 980 },
  nombreSinTrato: { trato: '', nombre: 'Guadalupe', cuenta: '#01-01-08624-0055501', monto: 705 },
  // José Ángel: «Angel» en el nombre del cliente no es el gestor.
  seLlamaAngel: { trato: 'señor', nombre: 'Jose Angel', cuenta: '#01-01-08624-0066601', monto: 2210 },
};
const GESTORES_B = [['Angel Ubaldo', 'Angel'], ['García', 'García'], ['Carlos Camacho', 'Carlos']];
// La hora de cada franja en la matriz (las etiquetas de hora se prueban aparte).
const HORA_B = { manana: 9, tarde: 17 };
let renders = 0, saltadas = 0;
const fallasB = [], porCombo = {};
const H = B.huellasBanco();
for (const p of B.PLANTILLAS) for (const [ck, c] of Object.entries(CLIENTES_B)) for (const franja of Object.keys(HORA_B)) for (const [yo, yoPila] of GESTORES_B) {
  const d = { ...c, franja, hora: HORA_B[franja], anteriorHoy: true, minutos: 30, yo, yoPila };
  const combo = `${p.tipo}·${ck}·${franja}`;
  porCombo[combo] = porCombo[combo] || new Set();
  if (B.noDisponible(p, d)) { saltadas++; continue; }
  porCombo[combo].add(p.id);
  let t;
  try { t = B.renderPlantilla(p, d); } catch (err) { fallasB.push(`${p.id}/${ck}/${franja}/${yo}: ${err.message}`); continue; }
  renders++;
  const m = B.verificarTextoBanco(t, d, p.tipo);
  if (m.length) fallasB.push(`${p.id}/${ck}/${franja}/${yo}: ${m.join(' · ')}`);
  if (B.idDeTexto(t) !== p.id) fallasB.push(`${p.id}/${ck}/${franja}/${yo}: la huella reconoce «${B.idDeTexto(t)}»`);
  const fin = t.replace(/\*/g, '').indexOf(H[p.id]) + H[p.id].length;
  if (fin > 220) fallasB.push(`${p.id}/${ck}/${franja}/${yo}: la huella termina en el carácter ${fin} (los enviados viajan recortados a 220)`);
  // El historial guarda 600 caracteres: la cuenta tiene que caber (el seguimiento la busca ahí).
  if (p.tipo === 'primer' && !B.traeLaCuenta(t.slice(0, 600), d.cuenta)) fallasB.push(`${p.id}/${ck}/${franja}/${yo}: la cuenta no cabe en los 600 caracteres que guarda el historial`);
}
ok(renders > 1000 && fallasB.length === 0, `${renders} textos armados (${saltadas} combinaciones que no aplican): sin huecos, concordancia, cifras, negritas, gestor, saludo y despedida, huella, la cuenta dentro de lo que guarda el historial`, fallasB.slice(0, 4).join(' | '));
const minimos = Object.entries(porCombo).map(([k, s]) => [k, s.size]).sort((a, b) => a[1] - b[1]);
ok(minimos.every(([k, n]) => n >= 9), 'cada tipo × cliente × franja tiene al menos 9 plantillas', minimos.slice(0, 4).map(([k, n]) => k + '=' + n).join(' '));
{
  let deNoche = '';
  try { B.renderPlantilla(B.PLANTILLAS.find(p => p.id === 'p17'), { ...CLIENTES_B.mujer, franja: 'noche', hora: 20, yo: 'Angel Ubaldo', yoPila: 'Angel' }); deNoche = 'se armó'; } catch (e) { deNoche = ''; }
  ok(!deNoche && B.franjaDeHora(19) === 'noche' && B.franjaDeHora(18) === 'tarde', 'de noche (19:00 en adelante) ninguna plantilla se arma: sus textos dicen «hoy voy a estar…», «sigo trabajando por la zona»', deNoche);
}
const pid = id => B.PLANTILLAS.find(p => p.id === id);
const dH9 = { ...CLIENTES_B.hombre, franja: 'manana', hora: 9, yo: 'Angel Ubaldo', yoPila: 'Angel' };
// «Estoy por comenzar mi recorrido» (p07), «Estoy por salir hacia la zona» (p14) y
// «Estoy por comenzar las visitas» (p21): él los escribió en la tarde, con «Buenas
// tardes» y «Que tenga una excelente tarde»: salen a cualquier hora del banco.
const MANANA_TARDE = ['p07', 'p14', 'p21'];
ok(MANANA_TARDE.every(id => [9, 11.5, 13, 17, 18.9].every(h => !B.noDisponible(pid(id), { ...dH9, franja: B.franjaDeHora(Math.floor(h)), hora: h })))
  && !!B.noDisponible(pid('s11'), { ...dH9, anteriorHoy: true, minutos: 30 })
  && [9, 11].every(h => !!B.noDisponible(pid('s30'), { ...dH9, hora: h, anteriorHoy: true, minutos: 30 })) && !B.noDisponible(pid('s30'), { ...dH9, franja: 'tarde', hora: 17, anteriorHoy: true, minutos: 30 }),
  'las franjas: p07, p14 y p21 («estoy por comenzar / por salir») salen a cualquier hora del banco (él los escribió en la tarde); «ya estoy por terminar» (s11) y «Antes de terminar mi recorrido de hoy» (s30) solo en la tarde');
{
  // En la tarde, tal cual (la fidelidad A); en la mañana, con su saludo y su despedida de mañana.
  const r = id => B.renderPlantilla(pid(id), { ...dH9, franja: 'manana', hora: 9 });
  const esperado = V466 ? {
    // v466 · Ya no dicen el recorrido; el saludo y la despedida de mañana, igual.
    p07: /^Buenos días, señor Israel\. Le habla Angel Ubaldo, gestor de cobranza de Banco Azteca\. Quería confirmar cómo vamos con su cuenta .* Que tenga un excelente día\.$/,
    p14: /^Hola, señor Israel\. Buenos días\. Soy Angel, gestor de cobranza de Banco Azteca\. Le escribo por el seguimiento de su cuenta .* Que tenga un excelente día\.$/,
    p21: /^Buenos días, señor Israel\. Soy Angel, gestor de cobranza de Banco Azteca\. Quise revisar con usted la cuenta .* Que tenga un muy buen día\.$/,
  } : {
    p07: /^Buenos días, señor Israel\. Le habla Angel Ubaldo, gestor de cobranza de Banco Azteca\. Estoy por comenzar mi recorrido .* Que tenga un excelente día\.$/,
    p14: /^Hola, señor Israel\. Buenos días\. Soy Angel, gestor de cobranza de Banco Azteca\. Estoy por salir hacia la zona .* Que tenga un excelente día\.$/,
    p21: /^Buenos días, señor Israel\. Soy Angel, gestor de cobranza de Banco Azteca\. Estoy por comenzar las visitas .* Que tenga un muy buen día\.$/,
  };
  ok(MANANA_TARDE.every(id => esperado[id].test(r(id)) && B.verificarTextoBanco(r(id), dH9, 'primer').length === 0),
    'p07, p14 y p21 en la mañana: «Buenos días…» y «Que tenga un excelente / muy buen día»', MANANA_TARDE.map(id => r(id).slice(0, 90)).join(' | '));
}
// Las diez de la cuenta sin nombre, con nombre seguro: su trato y su nombre en el
// saludo, como las demás; sin nombre seguro, como él las escribió. Solo cambia el saludo.
const SIN_NOMBRE = B.PLANTILLAS.filter(p => p.tipo === 'primer' && p.nombre === 'sin').map(p => p.id);
const SALUDO_CON_NOMBRE = {
  p03: 'Buenas tardes, X. Soy', p06: 'Hola, ¿qué tal? Buenas tardes, X. Soy', p09: 'Buenas tardes, X. Soy', p12: 'Hola, buenas tardes, X. Mi nombre es',
  p15: 'Buenas tardes, X. Soy', p18: 'Hola, buenas tardes, X. Soy', p21: 'Buenas tardes, X. Soy', p24: 'Hola, buenas tardes, X. Soy',
  p27: 'Buenas tardes, X. Soy', p30: 'Hola, buenas tardes, X. Soy',
};
{
  const dT = c => ({ ...c, franja: 'tarde', hora: 17, yo: 'Angel Ubaldo', yoPila: 'Angel' });
  const malos = [];
  for (const id of SIN_NOMBRE) {
    const sin = B.renderPlantilla(pid(id), dT({ ...CLIENTES_B.hombre, trato: '', nombre: '' }));
    for (const [c, quien] of [[CLIENTES_B.hombre, 'señor Israel'], [CLIENTES_B.mujer, 'señorita Maria Guadalupe'], [CLIENTES_B.nombreSinTrato, 'Guadalupe']]) {
      const t = B.renderPlantilla(pid(id), dT(c));
      const abre = SALUDO_CON_NOMBRE[id].replace('X', quien);
      // Lo demás, idéntico al que él escribió sin nombre (con los datos de este cliente).
      const sinElNombre = t.replace(', ' + quien + '.', '.').split(c.cuenta).join(CLIENTES_B.hombre.cuenta).split(B.dineroBanco(c.monto)).join(B.dineroBanco(CLIENTES_B.hombre.monto))
        .replace(/\b(localizarla|buscarla)\b/g, x => x.replace(/a$/, 'e'));
      if (!t.startsWith(abre) || sinElNombre !== sin || B.verificarTextoBanco(t, dT(c), 'primer').length) malos.push(`${id}/${quien}: «${t.slice(0, 70)}»`);
    }
    if (!sin.startsWith(SALUDO_CON_NOMBRE[id].replace(', X', ''))) malos.push(`${id} sin nombre: «${sin.slice(0, 60)}»`);
  }
  ok(SIN_NOMBRE.length === 10 && malos.length === 0,
    'las diez de la cuenta sin nombre (p03, p06, p09…), con nombre seguro: «Buenas tardes, señor Israel.», «Hola, buenas tardes, señorita Maria Guadalupe.», «Hola, ¿qué tal? Buenas tardes, Guadalupe.»…; lo demás, idéntico; sin nombre seguro, como él las escribió', malos.slice(0, 3).join(' | '));
  // p08 y p20 («Hola, Judith, …»): él lo escribió así a una señorita. Al señor, con su trato.
  const p0820 = ['p08', 'p20'].map(id => [id,
    B.renderPlantilla(pid(id), dT(CLIENTES_B.hombre)), B.renderPlantilla(pid(id), dT(CLIENTES_B.mujer)), B.renderPlantilla(pid(id), dT(CLIENTES_B.nombreSinTrato)), B.renderPlantilla(pid(id), dT(CLIENTES_B.seLlamaAngel))]);
  ok(p0820.every(([id, h, m, n, a]) => h.startsWith('Hola, señor Israel, buenas tardes. Soy ') && m.startsWith('Hola, Maria Guadalupe, buenas tardes. Soy ')
      && n.startsWith('Hola, Guadalupe, buenas tardes. Soy ') && a.startsWith('Hola, señor Jose Angel, buenas tardes. Soy ')
      && [[h, CLIENTES_B.hombre], [m, CLIENTES_B.mujer], [n, CLIENTES_B.nombreSinTrato], [a, CLIENTES_B.seLlamaAngel]].every(([t, c]) => B.verificarTextoBanco(t, dT(c), 'primer').length === 0)),
    'p08 y p20: al señor «Hola, señor Israel, buenas tardes.»; a la señorita «Hola, Maria Guadalupe, buenas tardes.» (como él lo escribió); sin trato, el nombre solo', p0820.map(x => x.slice(1).map(t => t.slice(0, 40)).join(' / ')).join(' | '));
}
ok(B.nombreDudoso('GARCIA') && B.nombreDudoso('MA. DE JESUS LOPEZ') && B.nombreDudoso('LOPEZ GARCIA MA. DE JESUS') && B.nombreDudoso('MA DE JESUS LOPEZ') && B.nombreDudoso('J. GUADALUPE PEREZ')
  && B.nombreDudoso('MA.DE JESUS LOPEZ') && B.nombreDudoso('LOPEZ GARCIA MA.DE JESUS') && B.nombreDudoso('J.GUADALUPE PEREZ')
  && !B.nombreDudoso('MARIA DE JESUS LOPEZ') && !B.nombreDudoso('MARIA DE LOS ANGELES RUIZ') && !B.nombreDudoso('JUAN HUMBERTO RAMIREZ SOTO'),
  'sin trato, nombre dudoso: una palabra («GARCIA») o una abreviatura («MA. DE JESUS», «J. GUADALUPE», también pegada: «MA.DE JESUS»); las partículas («DE», «LOS») no lo son');
// La pila que puede ser apellido (nombreInseguro), con el saludo y el trato que
// calcula casoGestorIA (nombrePilaIA, nombreParaSaludarIA, tratoIA).
const { nombrePilaIA, tratoIA } = await import(de(RAIZ, 'www/ia-nucleo.js'));
const { nombreParaSaludarIA } = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
function saludoYTrato(nombre) {
  const pila = nombrePilaIA(nombre);
  const saludo = (pila.seguro && pila.pila) ? nombreParaSaludarIA(pila.pila) : '';
  const trato = saludo ? (tratoIA(pila.pila) || (/^mar[ií]a\b/i.test(pila.pila) ? 'señorita' : '')) : '';
  return { saludo, trato };
}
const inseguro = n => { const { saludo, trato } = saludoYTrato(n); return B.nombreInseguro(n, saludo, trato); };
// Los nombres que el banco NO puede nombrar: «señor Angel» a María y a Juana.
const NOMBRES_INSEGUROS = ['DEL ANGEL HERNANDEZ MARIA', 'DEL ANGEL CRUZ JUANA', 'SAN JUAN PEREZ ROSA', 'SANTA ANA LOPEZ JUAN', 'DE JESUS LOPEZ MARIA',
                           'HERNANDEZ ANGEL MARIA', 'SALVADOR PEREZ MARIA', 'MARIA HERNANDEZ ANGEL', 'ANGEL MARTHA LOPEZ', 'GARCIA ISRAEL MARTHA', 'MA.DE JESUS LOPEZ'];
const NOMBRES_SEGUROS = ['ISRAEL MARTINEZ SOTO', 'MARTINEZ SOTO ISRAEL', 'HERNANDEZ CRUZ JUDITH', 'PEREZ GARZA JOSE LUIS', 'MARIA DE JESUS LOPEZ', 'MARIA DE LOS ANGELES RUIZ',
                         'JOSE MARIA LOPEZ', 'LOPEZ PEREZ JOSE MARIA', 'MIGUEL ANGEL SALAS', 'JOSE ANGEL LOPEZ', 'DE LA CRUZ MARIA GUADALUPE', 'MARIA GUADALUPE TORRES LUNA',
                         'ROSA ELENA VEGA', 'JUAN DE DIOS PEREZ', 'MARIA DE LOURDES GARCIA LOPEZ', 'GUADALUPE SALAS RIOS', 'CRUZ LOPEZ ALEJANDRA', 'JUAN HUMBERTO RAMIREZ SOTO'];
{
  const malI = NOMBRES_INSEGUROS.filter(n => !inseguro(n)).map(n => `${n} → «${saludoYTrato(n).trato} ${saludoYTrato(n).saludo}»`);
  const malS = NOMBRES_SEGUROS.filter(n => inseguro(n)).map(n => `${n}: ${inseguro(n)}`);
  ok(malI.length === 0 && malS.length === 0,
    'nombre inseguro (la pila puede ser apellido): «DEL ANGEL HERNANDEZ MARIA», «DEL ANGEL CRUZ JUANA» (detrás de una partícula), «… ANGEL MARIA» (la última, del otro género), «ANGEL MARTHA LOPEZ» (de hombre y de mujer); los de siempre («MARTINEZ SOTO ISRAEL», «JOSE MARIA LOPEZ», «MARIA DE JESUS», «MIGUEL ANGEL») siguen seguros',
    [...malI, ...malS].slice(0, 4).join(' | '));
}
const dSeg = { ...CLIENTES_B.hombre, franja: 'tarde', hora: 17, anteriorHoy: true, yo: 'Angel Ubaldo', yoPila: 'Angel' };
ok(!B.noDisponible(pid('s01'), { ...dSeg, minutos: 45 }) && !!B.noDisponible(pid('s01'), { ...dSeg, minutos: 200 }) && !!B.noDisponible(pid('s01'), { ...dSeg, anteriorHoy: false, minutos: Infinity })
  && !B.noDisponible(pid('s16'), { ...dSeg, minutos: 200 }) && !!B.noDisponible(pid('s16'), { ...dSeg, minutos: 300 }),
  '«hace un momento» (s01, s03) hasta 90 minutos después y «hace rato» (s16) hasta 4 horas; el anterior de otro día, nunca');
ok(!!B.noDisponible(pid('s28'), { ...CLIENTES_B.sinNombre, franja: 'tarde', hora: 17, anteriorHoy: true, minutos: 30, yo: 'Angel Ubaldo' })
  && !!B.noDisponible(pid('p01'), { ...CLIENTES_B.nombreSinTrato, franja: 'tarde', hora: 17, yo: 'Angel Ubaldo' })
  && !B.noDisponible(pid('p08'), { ...CLIENTES_B.nombreSinTrato, franja: 'tarde', hora: 17, yo: 'Angel Ubaldo' }),
  'sin trato seguro: ni «contactarlo» ni el trato; con nombre seguro y sin trato, solo el nombre («Hola, Guadalupe, …»)');
ok(B.verificarTextoBanco(B.renderPlantilla(pid('p01'), { ...CLIENTES_B.seLlamaAngel, franja: 'tarde', hora: 17, yo: 'García', yoPila: 'García' }), { ...CLIENTES_B.seLlamaAngel, franja: 'tarde', yo: 'García', yoPila: 'García' }, 'primer').length === 0,
  'un cliente José Ángel con el gestor García: la revisión no lo confunde con el gestor');
const conGenero = B.PLANTILLAS.find(p => p.id === 'p13');
ok(B.renderPlantilla(conGenero, { ...CLIENTES_B.mujer, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' }).includes('quise localizarla')
  && B.renderPlantilla(conGenero, { ...CLIENTES_B.hombre, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' }).includes('quise localizarle'),
  'la concordancia: «localizarla» a la señorita, «localizarle» al señor (como él lo escribió)');
ok(B.cuentaComoAngel('0101086240081426') === '#01-01-08624-0081426' && B.cuentaComoAngel('01-01-08624-0081426') === '#01-01-08624-0081426' && B.cuentaComoAngel('#01-01-08624-0081426') === '#01-01-08624-0081426',
  'la cuenta como la escribe él: «#01-01-08624-0081426», venga como venga');

// ── C · LA SELECCIÓN POR EL HANDLER ───────────────────────────────────
const memoria = store => ({ leer: k => store[k] ?? null, escribir: (k, v) => { store[k] = String(v); }, borrar: k => { delete store[k]; } });
function enviar(store, cliente, clave, texto, ahora) { agregarTurnoIA(memoria(store), claveHist(cliente, clave), 'gestor', texto, () => ahora + 60e3); }
const israel = clienteDe('ISRAEL MARTINEZ SOTO', '#01-01-08624-0081426', '8345550099');
const lupita = clienteDe('MARIA GUADALUPE TORRES LUNA', '#01-01-09305-2910099', '8345550100');
llamadasModelo = 0;

// La serie: ¿repite antes de agotar? (la usa D con una serie plantada)
function revisarSerie(ids, cuantas) {
  const vistos = new Set();
  for (let i = 0; i < ids.length; i++) {
    if (vistos.has(ids[i]) && vistos.size < cuantas) return `repite ${ids[i]} el día ${i + 1} con ${vistos.size} de ${cuantas} usadas`;
    if (vistos.size >= cuantas) vistos.clear();
    vistos.add(ids[i]);
  }
  return '';
}
async function serieDias({ cliente, clave, dias, hora, guardarMemoria = true, gestor, pila = '' }) {
  const store = {}, ids = [], textos = [], respuestas = [], fugas = [];
  for (let i = 0; i < dias; i++) {
    const ahora = aLas(i, hora);
    const r = await pedir(handler, crudoDe({ cliente, clave, ahora, store, gestor }));
    respuestas.push(r.js);
    const t = (r.js.final && r.js.final.texto) || '';
    ids.push(r.js.final && r.js.final.banco ? r.js.final.banco.id : '(' + r.js.modelo + ')');
    textos.push(t);
    if (guardarMemoria) { guardar(store, r.js); enviar(store, cliente, clave, t, ahora); }
    // La memoria de variedad es de TODOS los clientes: el nombre de este no se queda ahí.
    if (pila && String(store['iaVar:ficha'] || '').includes(pila)) fugas.push(`día ${i + 1} (${ids[i]})`);
  }
  return { ids, textos, respuestas, store, fugas };
}
// ¿Algún mensaje repite el arranque del anterior AL MISMO cliente? (la usa D con una serie plantada)
function arranquesSeguidos(textos, d = { yo: 'Angel Ubaldo', yoPila: 'Angel' }) {
  const a = textos.map(t => B.arranqueDe(t, d));
  return a.map((x, i) => (i && x === a[i - 1] ? `#${i + 1}: «${x}»` : '')).filter(Boolean);
}
// «hace un momento» / «hace rato» contra los minutos desde el mensaje anterior (la usa D).
function revisarMomento(pasos) {
  return pasos.filter(x => (/hace un momento/.test(x.texto) && !(x.minutos <= 90)) || (/hace rato/.test(x.texto) && !(x.minutos <= 240)))
    .map(x => `${x.id || '?'} a los ${Math.round(x.minutos)} min`);
}
// Un mensaje a un crédito que hoy no recibió nada con su cuenta: primer mensaje, con su cuenta y su monto (la usa D).
function revisarCredito(x) {
  if (x.cuentaHoy) return '';
  if (x.tipo !== 'primer') return `${x.id}: ${x.tipo} a un crédito que hoy no recibió su cuenta`;
  if (!x.texto.includes('*' + x.cuenta + '*') || !x.texto.includes('*' + x.monto)) return `${x.id}: sin su cuenta o su monto en negritas`;
  return '';
}
// El teléfono compartido y el tope del seguimiento: un seguimiento solo si lo
// último con cuenta que recibió ese teléfono es ESTA cuenta, después de ese
// mensaje el teléfono solo recibió lo de este crédito (sus seguimientos: un
// mensaje del otro crédito sin su cuenta también deja el seguimiento debajo de
// otro) y desde ese mensaje pasaron SEGUIMIENTO_DESDE_MIN minutos (la usa D con
// la decisión de la ronda anterior y sin el tope).
// envios: [{ cuenta (la que trae el texto, '' si ninguna), de (el crédito al que se mandó), ahora }].
function revisarTelefono(envios, x) {
  if (x.tipo !== 'seguimiento') return '';
  const antes = envios.filter(e => e.ahora <= x.ahora);
  const conCuenta = antes.filter(e => e.cuenta);
  const ult = conCuenta[conCuenta.length - 1];
  if (!ult || ult.cuenta !== x.cuenta) return `${x.id || '?'}: seguimiento a ${x.cuenta} y lo último con cuenta que recibió el teléfono fue ${ult ? ult.cuenta : 'nada'}`;
  const ajeno = antes.slice(antes.lastIndexOf(ult) + 1).find(e => (e.de || e.cuenta) !== x.cuenta);
  if (ajeno) return `${x.id || '?'}: seguimiento a ${x.cuenta} y después de su mensaje el teléfono recibió uno de ${ajeno.de || 'otro crédito'}${ajeno.cuenta ? '' : ' sin su cuenta'}`;
  const desde = (x.ahora - ult.ahora) / 60000;
  if (desde < B.SEGUIMIENTO_DESDE_MIN) return `${x.id || '?'}: seguimiento a los ${Math.round(desde)} min del mensaje con su cuenta (desde los ${B.SEGUIMIENTO_DESDE_MIN})`;
  return '';
}
// La misma primera frase (lo que el cliente ve arriba) en dos mensajes seguidos al mismo cliente (la usa D).
function frasesSeguidas(textos, d = { yo: 'Angel Ubaldo', yoPila: 'Angel' }) {
  const a = textos.map(t => B.primeraFraseDe(t, d));
  return a.map((x, i) => (i && x === a[i - 1] ? `#${i + 1}: «${x}»` : '')).filter(Boolean);
}
// Un cliente sin nombre seguro: el saludo (lo que va antes de la presentación)
// no lleva trato ni ninguna palabra de su nombre (la usa D).
function revisarSinNombre(texto, nombreCompleto) {
  const i = texto.search(/(Soy|Le habla|Le escribe|Mi nombre es) /);
  const saludo = i > 0 ? texto.slice(0, i) : texto.slice(0, 80);
  const sa = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const palabras = String(nombreCompleto).split(/[\s.]+/).map(sa).filter(w => w.length >= 3);
  const malo = /\bseñor(a|ita)?\b/.test(saludo) ? 'trato' : palabras.find(w => new RegExp('\\b' + w + '\\b').test(sa(saludo)));
  return malo ? `«${saludo.trim()}» (${malo})` : '';
}
// Una regeneración con el mismo texto que la anterior (la usa D).
const revisarRegeneracion = (anterior, nuevo) => (anterior && anterior === nuevo ? 'regeneró el mismo texto: «' + nuevo.slice(0, 50) + '…»' : '');
// El cliente del grupo forzado al que el filtro de arranques de otros clientes
// no se le aplicó porque dejaba menos de 3 (C4, C7): sin el de los tres últimos
// (nivel 1 o 'cliente') puede repetir uno de los tres anteriores; sin ninguno
// ('cliente'), también el del cliente anterior.
const grupoSinFiltro = (b, nivel = 3) => !!(b && b.grupoForzado && (nivel === 3 ? b.arranqueDistinto !== 3 : b.arranqueDistinto === 'cliente'));
// Una vuelta que se reinicia sin agotar (la usa D).
const revisarReinicio = dg => (dg.reinicio && dg.enVuelta < dg.disponibles ? `reinicio con ${dg.enVuelta} de ${dg.disponibles} usadas` : '');
// Una plantilla que el cliente recibe otra vez antes de que pasen `k` mensajes
// (la vuelta nueva que empieza con una de las últimas que recibió; la usa D).
function revisarVentana(ids, k) {
  for (let i = 1; i < ids.length; i++) { const j = ids.slice(Math.max(0, i - k), i).lastIndexOf(ids[i]); if (j >= 0) return `${ids[i]} el mensaje ${i + 1}, a ${Math.min(i, k) - j} de la anterior (ventana ${k})`; }
  return '';
}
// La memoria vieja (la usa D): la generada cuenta como recibida aunque no se mande
// ('+p07@…' → 'p07'), o la vuelta reiniciada olvida el orden (sin '-p07').
function alterarVuelta(store, clave, f) {
  const k = 'iaPalancas:' + clave;
  try { store[k] = JSON.stringify(JSON.parse(store[k]).map(r => r.map(x => (typeof x === 'string' && x.startsWith('banco-ya:') ? 'banco-ya:' + f(x.slice(9).split('.').filter(Boolean)).join('.') : x)))); } catch (e) { /* sin palancas */ }
}
// La apertura del último mensaje en la memoria de variedad (de todos), como la guarda el servidor.
const aperturaGuardada = store => { try { return JSON.parse(store['iaVar:ficha']).a[0] || ''; } catch (e) { return ''; } };
const comoUsada = ents => ents.map(x => x.replace(/^\+([ps]\d\d)@.*$/, '$1'));
const sinOrden = ents => ents.filter(x => !x.startsWith('-'));
// Un cliente a diario a las 17:00 con tres generaciones (la usan C9 y D).
async function serieRegenerando({ cliente, clave, dias, alterar = null, manda = 2 }) {
  const store = {}, recibidas = [], porDia = [], quedaban = [];
  for (let dia = 0; dia < dias; dia++) {
    const ids = [];
    for (let k = 0; k < 3; k++) {
      const ahora = aLas(dia, 17) + k * 2 * 60e3;
      const r = await pedir(handler, crudoDe({ cliente, clave, ahora, store }));
      guardar(store, r.js);
      if (alterar) alterarVuelta(store, clave, alterar);
      const b = r.js.final.banco || {};
      ids.push(b.id || '(' + r.js.modelo + ')');
      if (k === 0) quedaban.push(b.disponibles - b.enVuelta);
      if (k === manda) { enviar(store, cliente, clave, r.js.final.texto, ahora); recibidas.push(b.id || '(' + r.js.modelo + ')'); }
    }
    porDia.push(ids);
  }
  return { recibidas, porDia, quedaban, store };
}
// Un cliente a diario a las 17:00, cada uno mandado (la usan C10 y D).
async function serieVentana({ cliente, clave, dias = 90, alterar = null, pila = '' }) {
  const store = {}, ids = [], reinicios = [], fugas = [];
  for (let i = 0; i < dias; i++) {
    const ahora = aLas(i, 17);
    const r = await pedir(handler, crudoDe({ cliente, clave, ahora, store }));
    guardar(store, r.js);
    if (alterar) alterarVuelta(store, clave, alterar);
    const b = r.js.final.banco || {};
    ids.push(b.id || '(' + r.js.modelo + ')');
    if (b.reinicio) reinicios.push(i);
    // La memoria de variedad es de TODOS los clientes: el nombre de este no se queda ahí.
    if (pila && String(store['iaVar:ficha'] || '').includes(pila)) fugas.push(`día ${i + 1} (${ids[i]})`);
    enviar(store, cliente, clave, r.js.final.texto, ahora);
  }
  return { ids, reinicios, fugas };
}
// Un cliente a diario a las 17:00 con de una a cuatro generaciones (2 minutos
// entre una y otra) y se manda una de ellas al azar sembrado (a veces ninguna).
// Cuenta las regeneraciones que repiten el texto de la anterior (la usan C12 y D).
async function serieRegenerandoVariable({ cliente, clave, dias, semilla }) {
  let a = semilla >>> 0; const rnd = () => { a = (a * 1103515245 + 12345) >>> 0; return a / 4294967296; };
  const store = {}, iguales = [], reinicios = [], recibidas = [];
  let regeneraciones = 0, sustitutas = 0, sustitutasMandadas = 0;
  for (let dia = 0; dia < dias; dia++) {
    const k = 1 + Math.floor(rnd() * 4), manda = rnd() < 0.1 ? -1 : Math.floor(rnd() * k);
    let previo = '';
    for (let j = 0; j < k; j++) {
      const ahora = aLas(dia, 17) + j * 2 * 60e3;
      const r = await pedir(handler, crudoDe({ cliente, clave, ahora, store }));
      guardar(store, r.js);
      const b = r.js.final.banco || {};
      const t = r.js.final.texto;
      if (j > 0) { regeneraciones++; if (t === previo) iguales.push({ dia, id: b.id || r.js.modelo, sinAlternativa: !!b.sinAlternativa }); }
      if (b.sustituta) sustitutas++;
      const rr = revisarReinicio(b);
      if (rr) reinicios.push(`día ${dia + 1}: ${rr}`);
      if (j === manda) {
        enviar(store, cliente, clave, t, ahora);
        // La sustituta es una que ya recibió: si se manda, la recibe otra vez (a propósito: la otra era el mismo texto).
        if (b.sustituta) sustitutasMandadas++; else recibidas.push(b.id || '(' + r.js.modelo + ')');
      }
      previo = t;
    }
  }
  return { iguales, regeneraciones, sustitutas, sustitutasMandadas, reinicios, recibidas };
}
// 50 clientes nuevos con trato el mismo día, de 9:00 a 18:36, cada uno mandado,
// una sola memoria (la usan C13 y D). Por el handler, o con elegirPlantilla
// directo y la memoria de variedad escrita igual que el servidor (directo: así
// D puede probar la selección de la ronda anterior, minForzado 1).
async function diaDeNuevos({ dia, semilla, n = 50, directo = false, minForzado = B.MIN_FORZADO }) {
  const PILAS = ['ISRAEL', 'JUAN CARLOS', 'ROSA ELENA', 'PEDRO', 'JUDITH', 'FRANCISCO JAVIER', 'KARLA PATRICIA', 'JOSE LUIS', 'MARTHA', 'ARMANDO', 'NORMA ALICIA', 'LUZ MARIA'];
  let a = semilla >>> 0; const rnd = () => { a = (a * 1103515245 + 12345) >>> 0; return a / 4294967296; };
  const { ahoraLocal } = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
  const store = {}, ids = [], cuenta = {};
  let v = { a: [], c: [] }, fuera = 0;
  for (let i = 0; i < n; i++) {
    const nombre = PILAS[Math.floor(rnd() * PILAS.length)] + ' SOTO LUNA';
    const num = `#01-01-0${8600 + (semilla % 50) * 10 + (i % 10)}-00${71000 + semilla * 100 + i}`;
    const cl = clienteDe(nombre, num, '8347' + String(100000 + semilla * 100 + i));
    const ahora = aLas(dia, 9 + i * (9.6 / n));
    let id;
    if (!directo) {
      const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-Nnuevo' + semilla + '-' + i, ahora, store }));
      guardar(store, r.js);
      enviar(store, cl, '-Nnuevo' + semilla + '-' + i, r.js.final.texto, ahora);
      if (r.js.modelo !== 'banco') { fuera++; continue; }
      id = r.js.final.banco.id;
    } else {
      const { saludo, trato } = saludoYTrato(nombre);
      const { hora, fecha } = ahoraLocal(new Date(ahora));
      const d = { trato, nombre: saludo, cuenta: B.cuentaComoAngel(num), monto: 1533, yo: 'Angel Ubaldo', yoPila: 'Angel', franja: B.franjaDeHora(hora), hora, anteriorHoy: false, minutos: Infinity };
      const m = { ciclo: [], idsPalancas: [], previo: '', enviados: [], aperturas: v.a.slice(), desdeCliente: [], soltada: '', confirmada: '' };
      const el = B.elegirPlantilla({ d, m, tipo: 'primer', semilla: num, fecha, ahoraMs: ahora, minForzado });
      id = el.plantilla.id;
      v = variedadConTextoIA(v, el.texto) || v;
      v = JSON.parse(B.variedadSinNombreBanco({ 'iaVar:ficha': JSON.stringify(v) }, d.nombre)['iaVar:ficha']);
    }
    ids.push(id);
    cuenta[id] = (cuenta[id] || 0) + 1;
  }
  const max = Math.max(...Object.values(cuenta));
  const top = Object.entries(cuenta).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, c]) => k + '×' + c).join(' ');
  return { ids, cuenta, max, top, fuera };
}
// El reparto del orden: con muchas semillas, ninguna plantilla sale primera más del doble de lo parejo (la usa D con el orden viejo).
function revisarReparto(primera, ids, n = 20000) {
  const c = {};
  for (let i = 0; i < n; i++) { const id = primera(ids, `#01-01-0${8600 + (i % 900)}-00${71000 + i}|2026-10-${String(5 + (i % 20)).padStart(2, '0')}|primer`); c[id] = (c[id] || 0) + 1; }
  const max = Math.max(...ids.map(id => c[id] || 0)), min = Math.min(...ids.map(id => c[id] || 0)), parejo = n / ids.length;
  return { max: (100 * max / n).toFixed(2) + '%', min: (100 * min / n).toFixed(2) + '%', parejo: (100 / ids.length).toFixed(2) + '%', mal: max > 2 * parejo || min < parejo / 2 };
}
const dHombreTarde = { ...CLIENTES_B.hombre, franja: 'tarde', hora: 17, anteriorHoy: false, yo: 'Angel Ubaldo', yoPila: 'Angel' };
const primerosTarde = B.PLANTILLAS.filter(p => p.tipo === 'primer' && !B.noDisponible(p, dHombreTarde)).length;
if (ENCENDIDO) {
  console.log('\nC · la selección (armar-prompt, modo final, con la memoria que escribe)');
  // C1 · 30 días seguidos al mismo cliente a las 17:00, mandando cada uno.
  const s1 = await serieDias({ cliente: israel, clave: '-Nisrael', dias: 30, hora: 17, pila: 'Israel' });
  ok(llamadasModelo === 0, 'el banco no llama al modelo (30 mensajes, 0 llamadas)', String(llamadasModelo));
  ok(s1.respuestas.every(r => r.modelo === 'banco' && r.final.banco.tipo === 'primer'), '30 días seguidos: todos del banco y todos primer mensaje (el anterior fue otro día)', s1.ids.join(' '));
  ok(new Set(s1.ids.slice(0, primerosTarde)).size === primerosTarde && !revisarSerie(s1.ids, primerosTarde),
    `sin repetir hasta agotar: los primeros ${primerosTarde} distintos (las que sirven a las 17:00), luego otra vuelta`, revisarSerie(s1.ids, primerosTarde) + ' · ' + s1.ids.join(' '));
  ok(s1.ids.slice(1).every((id, i) => id !== s1.ids[i]), 'nunca la misma dos días seguidos');
  ok(arranquesSeguidos(s1.textos).length === 0, 'nunca el mismo arranque (saludo y presentación) dos días seguidos al mismo cliente', arranquesSeguidos(s1.textos).join(' '));
  ok(s1.ids.some(id => id === 'p08' || id === 'p20') && s1.fugas.length === 0,
    'p08 y p20 («Hola, Israel, …») no dejan su nombre en la memoria de variedad, que es de todos los clientes', s1.fugas.join(' ') || s1.ids.join(' '));
  ok(s1.textos.every(t => /^[^.?]*[.?]?[^.?]*?buenas tardes/i.test(t) && !/buen[oa]s (días|noches)/i.test(t) && !/Que tenga [^.]*noche\.$/.test(t)),
    'a las 17:00 todos saludan «buenas tardes» y ninguno se despide con «noche»');
  const saludoDe = t => t.slice(0, Math.max(0, t.search(/(Soy|Le habla|Le escribe|Mi nombre es) /)));
  ok(s1.textos.every(t => saludoDe(t).includes('señor Israel')) && SIN_NOMBRE.every(id => s1.ids.includes(id)) && MANANA_TARDE.every(id => s1.ids.includes(id)),
    '30 días: todos lo saludan «señor Israel» (también las diez de la cuenta sin nombre y p08/p20), y p07, p14 y p21 salen a las 17:00', s1.textos.filter(t => !saludoDe(t).includes('señor Israel')).map(t => t.slice(0, 50)).join(' | '));
  // C2 · 5 regeneraciones el mismo día (sin mandar).
  {
    const store = {}, ids = [];
    for (let i = 0; i < 5; i++) {
      const r = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nlupita', ahora: aLas(1, 17) + i * 60e3, store }));
      guardar(store, r.js);
      ids.push(r.js.final.banco ? r.js.final.banco.id : r.js.modelo);
    }
    ok(new Set(ids).size === 5 && ids.every(id => /^p\d\d$/.test(id)), '5 regeneraciones el mismo día: 5 plantillas distintas', ids.join(' '));
    // Determinista con la memoria: la misma memoria da la misma.
    const c = crudoDe({ cliente: lupita, clave: '-Nlupita', ahora: aLas(1, 17) + 9 * 60e3, store });
    const a = await pedir(handler, c), b = await pedir(handler, c);
    ok(a.js.final.texto === b.js.final.texto && JSON.stringify(a.js.palancas) === JSON.stringify(b.js.palancas), 'determinista: la misma memoria da el mismo mensaje y las mismas palancas');
  }
  // C3 · el seguimiento: solo si el anterior se mandó HOY y no contestó.
  {
    const store = {}, clave = '-Nseg', pasos = [];
    const gen = async (ahora, mandar = true) => {
      const r = await pedir(handler, crudoDe({ cliente: israel, clave, ahora, store }));
      guardar(store, r.js);
      const b = r.js.final.banco || {};
      pasos.push({ id: b.id, tipo: b.tipo, texto: r.js.final.texto, ahora });
      if (mandar) enviar(store, israel, clave, r.js.final.texto, ahora);
      return b;
    };
    const p1 = await gen(aLas(2, 10));
    const p2 = await gen(aLas(2, 11.5));
    const p3 = await gen(aLas(2, 13), false);
    const p3b = await gen(aLas(2, 13.1));
    agregarTurnoIA(memoria(store), claveHist(israel, clave), 'cliente', 'Ahorita no tengo, el viernes le doy', () => aLas(2, 14));
    const p4 = await gen(aLas(2, 15));
    const p5 = await gen(aLas(3, 9.5));
    ok(p1.tipo === 'primer' && p2.tipo === 'seguimiento' && p3.tipo === 'seguimiento' && p3b.tipo === 'seguimiento', 'mandado a las 10:00 → a las 11:30 y a las 13:00 sale seguimiento', pasos.map(x => x.tipo + ':' + x.id).join(' '));
    ok(new Set([p2.id, p3.id, p3b.id]).size === 3, 'los seguimientos del día no se repiten (tampoco al regenerar)', [p2.id, p3.id, p3b.id].join(' '));
    ok(p4.tipo === 'primer', 'si contestó después del último mensaje, ya no es seguimiento', p4.tipo);
    ok(p5.tipo === 'primer', 'al día siguiente vuelve el primer mensaje', p5.tipo);
    ok(pasos.filter(x => /hace un momento|hace rato/.test(x.texto)).every(x => x.tipo === 'seguimiento'), '«hace un momento / hace rato» solo en el seguimiento (el anterior fue hoy)');
    ok(pasos.filter(x => x.tipo === 'seguimiento').every(x => !/gestor de cobranza|\*#/.test(x.texto)), 'el seguimiento no repite la presentación ni la cuenta');
    // Sin el crudo (el teléfono con la entrada ya armada): sin fechas, nunca seguimiento.
    const d = await import(de(RAIZ, 'www/ia-entrada.js'));
    const e = d.desdeCrudoIA(crudoDe({ cliente: israel, clave, ahora: aLas(2, 16), store }));
    const r = JSON.parse((await conReloj(aLas(2, 16), () => handler({ httpMethod: 'POST', body: JSON.stringify({ ...e.entrada, final: true }) }))).body);
    ok(r.modelo === 'banco' && r.final.banco.tipo === 'primer' && Array.isArray(r.palancas) && r.palancas[0].startsWith('banco:'), 'sin el crudo (sin fechas): primer mensaje, con sus palancas', r.modelo);
  }
  // C3b · «hace un momento» solo si de verdad fue hace poco: el primero a las
  //       8:30 y el seguimiento a las 18:30 (10 horas) nunca dice «hace un
  //       momento» ni «hace rato»; 45 minutos después, sí puede.
  {
    const store = {}, clave = '-Nmom', pasos = [];
    const r0 = await pedir(handler, crudoDe({ cliente: israel, clave, ahora: aLas(9, 8.5), store }));
    guardar(store, r0.js); enviar(store, israel, clave, r0.js.final.texto, aLas(9, 8.5));
    for (let i = 0; i < 14; i++) {
      const ahora = aLas(9, 18.5) + i * 60e3;
      const r = await pedir(handler, crudoDe({ cliente: israel, clave, ahora, store }));
      guardar(store, r.js);
      const b = r.js.final.banco || {};
      pasos.push({ id: b.id, tipo: b.tipo, texto: r.js.final.texto, minutos: (ahora - aLas(9, 8.5) - 60e3) / 60000 });
    }
    ok(pasos.every(x => x.tipo === 'seguimiento') && pasos.every(x => !['s01', 's03', 's16'].includes(x.id)) && revisarMomento(pasos).length === 0,
      '10 horas después del primero: seguimiento, pero nunca «hace un momento» ni «hace rato» (14 regeneraciones)', pasos.map(x => x.id).join(' ') + ' · ' + revisarMomento(pasos).join(' '));
    const cerca = [];
    const store2 = {};
    const q0 = await pedir(handler, crudoDe({ cliente: israel, clave: '-Nmom2', ahora: aLas(9, 10), store: store2 }));
    guardar(store2, q0.js); enviar(store2, israel, '-Nmom2', q0.js.final.texto, aLas(9, 10));
    for (let i = 0; i < 27; i++) {
      const ahora = aLas(9, 10.75) + i * 60e3;
      const r = await pedir(handler, crudoDe({ cliente: israel, clave: '-Nmom2', ahora, store: store2 }));
      guardar(store2, r.js);
      cerca.push({ id: r.js.final.banco.id, texto: r.js.final.texto, minutos: (ahora - aLas(9, 10) - 60e3) / 60000 });
    }
    ok(cerca.some(x => ['s01', 's03', 's16'].includes(x.id)) && revisarMomento(cerca).length === 0, '45 minutos después del primero: «hace un momento» sí puede salir', cerca.map(x => x.id).join(' '));
  }
  // C3c · Dos créditos con el mismo teléfono (el historial va por teléfono; el
  //       seguimiento no dice la cuenta ni el monto): seguimiento solo si lo
  //       último con cuenta que recibió el teléfono es ESTA cuenta; si después
  //       llegó la del otro crédito, primer mensaje con la suya.
  {
    const tel = '8345550777';
    const juan = clienteDe('JUAN HUMBERTO RAMIREZ SOTO', '#01-01-08624-0071816', tel);
    const judith = clienteDe('JUDITH HERNANDEZ CRUZ', '#01-01-09305-2910652', tel);
    const J = [juan, '-Ntel-a', 1375], U = [judith, '-Ntel-b', 709];
    const escenario = async (dia, pasos) => {
      const store = {}, envios = [], salida = [], malos = [];
      for (const [[cl, clave, monto], hora, textoV431] of pasos) {
        const ahora = aLas(dia, hora);
        // Un mensaje de la v431 a ese crédito (el gestor lo escribió por el modelo), con o sin su cuenta.
        if (textoV431) {
          agregarTurnoIA(memoria(store), claveHist(cl, clave), 'gestor', textoV431, () => ahora);
          envios.push({ cuenta: B.traeLaCuenta(textoV431, B.cuentaComoAngel(cl.numCliente)) ? B.cuentaComoAngel(cl.numCliente) : '', de: B.cuentaComoAngel(cl.numCliente), ahora });
          continue;
        }
        const r = await pedir(handler, crudoDe({ cliente: cl, clave, ahora, store, hoja: { montoManual: String(monto) } }));
        guardar(store, r.js);
        const b = r.js.final.banco || {};
        const ult = envios[envios.length - 1];
        const x = { id: b.id, tipo: b.tipo, texto: r.js.final.texto, cuenta: B.cuentaComoAngel(cl.numCliente), monto: B.dineroBanco(monto), ahora,
                    minutos: ult ? (ahora - ult.ahora) / 60000 : Infinity };
        const m = revisarTelefono(envios, x) || revisarCredito({ ...x, cuentaHoy: x.tipo === 'seguimiento' }) || revisarMomento([x]).join(' ');
        if (m) malos.push(m);
        salida.push(x);
        enviar(store, cl, clave, x.texto, ahora);
        envios.push({ cuenta: B.traeLaCuenta(x.texto, x.cuenta) ? x.cuenta : '', de: x.cuenta, ahora: ahora + 60e3 });
      }
      return { tipos: salida.map(x => x.tipo), ids: salida.map(x => x.id), salida, malos };
    };
    const e1 = await escenario(10, [[J, 10], [U, 10.1], [U, 11], [J, 11.1]]);
    ok(e1.malos.length === 0 && e1.tipos.join() === 'primer,primer,seguimiento,primer',
      'Juan 10:00 → Judith 10:06 → Judith 11:00 (su seguimiento: lo último con cuenta fue la suya) → Juan 11:06: primer mensaje con SU cuenta y SU monto (después de su mensaje llegó el de Judith)',
      e1.salida.map(x => x.tipo + ':' + x.id).join(' ') + ' · ' + e1.malos.join(' | '));
    const e2 = await escenario(11, [[J, 9], [U, 10 + 40 / 60], [J, 11]]);
    const j11 = e2.salida[2];
    ok(e2.malos.length === 0 && j11.tipo === 'primer' && !['s01', 's03'].includes(j11.id) && j11.texto.includes('*#01-01-08624-0071816*') && j11.texto.includes('*$1,375'),
      'Juan 9:00 → Judith 10:40 → Juan 11:00 (el caso del revisor): primer mensaje con *#01-01-08624-0071816* y *$1,375*, nunca «hace un momento»', e2.salida.map(x => x.tipo + ':' + x.id).join(' ') + ' · ' + e2.malos.join(' | '));
    const e3 = await escenario(12, [[J, 10], [U, 13], [J, 13.5], [U, 13.6]]);
    ok(e3.malos.length === 0 && e3.tipos.every(t => t === 'primer'),
      'Juan 10:00 → Judith 13:00 → Juan 13:30 → Judith 13:36: los cuatro, primer mensaje (ningún seguimiento queda debajo del mensaje del otro crédito)', e3.salida.map(x => x.tipo + ':' + x.id).join(' ') + ' · ' + e3.malos.join(' | '));
    const e4 = await escenario(13, [[U, 9], [J, 10], [J, 11]]);
    ok(e4.malos.length === 0 && e4.tipos.join() === 'primer,primer,seguimiento',
      'Judith 9:00 → Juan 10:00 → Juan 11:00: seguimiento de Juan (lo último con cuenta fue la suya); «hace un momento» cuenta desde su mensaje', e4.salida.map(x => x.tipo + ':' + x.id).join(' ') + ' · ' + e4.malos.join(' | '));
    // El otro crédito por la v431 SIN su cuenta (el modelo no siempre la escribe):
    // después del mensaje de Juan solo caben sus seguimientos; otro mensaje al
    // teléfono sin la cuenta de Juan da primer mensaje.
    const V431_SIN_CUENTA = 'Hola, buenas tardes, señorita Judith. Paso hoy por su abono de $709 cuando esté por su zona. Quedo atento.';
    const e5 = await escenario(14, [[J, 10], [U, 10.5, V431_SIN_CUENTA], [J, 11]]);
    ok(e5.malos.length === 0 && e5.tipos.join() === 'primer,primer' && e5.salida[1].texto.includes('*#01-01-08624-0071816*'),
      'Juan 10:00 → Judith por la v431 sin su cuenta 10:30 → Juan 11:00: primer mensaje con su cuenta (antes salía seguimiento debajo del mensaje de Judith)', e5.salida.map(x => x.tipo + ':' + x.id + ' ' + x.texto.slice(0, 30)).join(' | ') + ' · ' + e5.malos.join(' | '));
    // Sus propios seguimientos sí caben: Juan 10:00 → su seguimiento 11:00 → 12:00, seguimiento otra vez.
    const e6 = await escenario(15, [[J, 10], [J, 11], [J, 12]]);
    ok(e6.malos.length === 0 && e6.tipos.join() === 'primer,seguimiento,seguimiento',
      'Juan 10:00 → su seguimiento 11:00 → 12:00: seguimiento (después de su mensaje solo hubo su seguimiento del banco)', e6.salida.map(x => x.tipo + ':' + x.id).join(' ') + ' · ' + e6.malos.join(' | '));
  }
  // C3d · La vuelta sobrevive a los mensajes por el modelo: uno por semana a las
  //       17:00 (10 semanas del banco), una noche con generar y regenerar (de
  //       noche no hay banco: dos generaciones por el modelo, las dos rondas de
  //       palancas) y 10 semanas más. El historial dura 30 días: sin la vuelta
  //       en las palancas, lo de hace 5 a 10 semanas volvería a salir.
  {
    const store = {}, clave = '-Nvuelta', ids = [];
    const gen = async ahora => { const r = await pedir(handler, crudoDe({ cliente: israel, clave, ahora, store })); guardar(store, r.js); return r; };
    for (let w = 0; w < 10; w++) { const ahora = aLas(20 + 7 * w, 17); const r = await gen(ahora); ids.push(r.js.final.banco ? r.js.final.banco.id : r.js.modelo); enviar(store, israel, clave, r.js.final.texto, ahora); }
    const n1 = await gen(aLas(20 + 7 * 10 - 3, 20.5));
    const n2 = await gen(aLas(20 + 7 * 10 - 3, 20.6));
    enviar(store, israel, clave, n2.js.final.texto, aLas(20 + 7 * 10 - 3, 20.6));
    const siguePal = String(store['iaPalancas:' + clave] || '');
    const rondas = JSON.parse(siguePal || '[]');
    const enLasDos = rondas.length === 2 && rondas.every(r => r.some(x => /^banco-ya:/.test(x)));
    let rehecha = false;
    for (let w = 10; w < 20; w++) { const ahora = aLas(20 + 7 * w, 17); const r = await gen(ahora); ids.push(r.js.final.banco ? r.js.final.banco.id : r.js.modelo); rehecha = rehecha || !!(r.js.final.banco && r.js.final.banco.vueltaRehecha); enviar(store, israel, clave, r.js.final.texto, ahora); }
    ok(n1.js.modelo !== 'banco' && n2.js.modelo !== 'banco' && enLasDos && !rehecha && ids.every(id => /^p\d\d$/.test(id)) && new Set(ids).size === 20,
      'dos mensajes por el modelo (de noche) arrastran la vuelta en sus palancas: 20 semanas del banco sin repetir (más de 30 días: el historial ya no las tiene)',
      `vuelta en las dos rondas: ${enLasDos} · rehecha: ${rehecha} · ${ids.join(' ')}`);
    ok(n1.js.palancas.filter(x => /^banco-ya:/.test(x)).length === 1 && n1.js.palancas.some(x => /^gestor/.test(x)) && !/banco-ya/.test(n1.js.systemPrompt + n1.js.userPrompt),
      'el mensaje por el modelo lleva sus palancas de siempre más una sola «banco-ya:» copiada, que el prompt no lee', JSON.stringify(n1.js.palancas));
  }
  // C3d' · Sin la vuelta en las palancas (memoria vieja o borrada) se rehace con
  //        lo mandado: 12 días del banco, se borra la memoria de palancas y 12
  //        días más: 24 distintas.
  {
    const store = {}, clave = '-Nvuelta2', ids = [];
    let rehecha = false;
    for (let i = 0; i < 24; i++) {
      if (i === 12) delete store['iaPalancas:' + clave];
      const ahora = aLas(20 + i, 17);
      const r = await pedir(handler, crudoDe({ cliente: israel, clave, ahora, store }));
      guardar(store, r.js);
      ids.push(r.js.final.banco.id);
      rehecha = rehecha || !!r.js.final.banco.vueltaRehecha;
      enviar(store, israel, clave, r.js.final.texto, ahora);
    }
    ok(rehecha && new Set(ids).size === 24, 'sin la vuelta en las palancas, se rehace con lo mandado (su historial): 24 días sin repetir', `rehecha: ${rehecha} · ${ids.join(' ')}`);
  }
  // C3e · El tope del seguimiento: el turno se guarda al abrir WhatsApp, no al
  //       enviar. Primer mensaje a las 17:00; a las 17:02 (regresó sin enviar)
  //       sale OTRO primer mensaje, distinto; a las 17:30, seguimiento.
  {
    const store = {}, clave = '-Ntope', envios = [], pasos = [];
    for (const h of [17, 17 + 2 / 60, 17.5]) {
      const ahora = aLas(16, h);
      const r = await pedir(handler, crudoDe({ cliente: israel, clave, ahora, store }));
      guardar(store, r.js);
      const b = r.js.final.banco || {};
      const x = { id: b.id, tipo: b.tipo, texto: r.js.final.texto, cuenta: '#01-01-08624-0081426', ahora };
      pasos.push(x);
      const m = revisarTelefono(envios, x);
      if (m) pasos.malo = m;
      enviar(store, israel, clave, x.texto, ahora);
      envios.push({ cuenta: B.traeLaCuenta(x.texto, x.cuenta) ? x.cuenta : '', de: x.cuenta, ahora: ahora + 60e3 });
    }
    ok(!pasos.malo && pasos.map(x => x.tipo).join() === 'primer,primer,seguimiento' && pasos[0].id !== pasos[1].id && pasos[1].texto.includes('gestor de cobranza'),
      `primer mensaje a las 17:00 → a las 17:02 otro primer mensaje distinto (con presentación, cuenta y monto) → a las 17:30 seguimiento (desde los ${B.SEGUIMIENTO_DESDE_MIN} min)`,
      pasos.map(x => x.tipo + ':' + x.id).join(' ') + ' ' + (pasos.malo || ''));
  }
  // C9 · Regenerar no gasta la vuelta: el gestor genera tres o cuatro para
  //      escoger uno (ia-nucleo.js). Un cliente a diario a las 17:00, tres
  //      generaciones (17:00, 17:02, 17:04) y se manda la tercera, 60 días: lo
  //      que de verdad recibió no repite antes de agotar las que sirven a esa
  //      hora; las dos que no mandó cada día no cuentan.
  {
    const s9 = await serieRegenerando({ cliente: israel, clave: '-Nregen', dias: 60 });
    const repetidasDia = s9.porDia.map((ids, i) => (new Set(ids).size < 3 && s9.quedaban[i] >= 3 ? `día ${i + 1}: ${ids.join(' ')}` : '')).filter(Boolean);
    ok(s9.recibidas.every(id => /^p\d\d$/.test(id)) && new Set(s9.recibidas.slice(0, primerosTarde)).size === primerosTarde && !revisarSerie(s9.recibidas, primerosTarde),
      `regenerar no gasta la vuelta: 60 días a las 17:00, tres generaciones al día y se manda la tercera: lo que recibió no repite antes de agotar las ${primerosTarde} (las que no mandó no cuentan)`,
      revisarSerie(s9.recibidas, primerosTarde) + ' · ' + s9.recibidas.join(' '));
    ok(repetidasDia.length === 0, 'las tres del día, distintas (salvo al final de la vuelta, si le quedan menos de tres)', repetidasDia.slice(0, 3).join(' | '));
    // Mandando la primera de las tres (luego regeneró dos sin mandar): igual.
    const s9b = await serieRegenerando({ cliente: lupita, clave: '-Nregen1', dias: 35, manda: 0 });
    ok(!revisarSerie(s9b.recibidas, primerosTarde) && new Set(s9b.recibidas.slice(0, primerosTarde)).size === primerosTarde,
      'mandando la primera y regenerando dos después (no se mandan): la mandada cuenta, las otras no', revisarSerie(s9b.recibidas, primerosTarde));
    // La pendiente se confirma con el historial del teléfono: si se mandó, «p07»; si no, «~p07» (y otro día se olvida).
    const pals = JSON.parse(s9.store['iaPalancas:-Nregen']);
    const ya = pals[pals.length - 1].find(x => x.startsWith('banco-ya:'));
    ok(/\.\+p\d\d@[0-9a-z]+$/.test(ya) && /(^|\.)~p\d\d(\.|$)/.test(ya) && /(^|[:.])-p\d\d(\.|$)/.test(ya),
      'la vuelta en la palanca: «+id@hora» la pendiente, «~id» las que no mandó hoy, «-id» el orden de la vuelta anterior', ya.slice(0, 160));
  }
  // C10 · Reinicio de la vuelta: la nueva no empieza con ninguna de las últimas
  //       que recibió (VENTANA_VUELTA; con pocas plantillas, la mitad). 90 días
  //       seguidos a las 17:00, cada uno mandado: con trato (30 plantillas, tres
  //       vueltas), sin nombre seguro (10, nueve vueltas) y solo con nombre (12).
  const xiu = clienteDe('XIUHTEC OCELOTL QUAUH', '#01-09-08806-0013999', '8345550101');
  const lupe = clienteDe('GUADALUPE SALAS RIOS', '#01-01-08624-0055501', '8345550102');
  const ventanaDe = n => Math.min(B.VENTANA_VUELTA, Math.floor(n / 2));
  for (const [nombre, cl, n, pila] of [['con trato', israel, primerosTarde, 'Israel'], ['sin nombre seguro', xiu, 10, ''], ['solo con nombre', lupe, 12, 'Guadalupe']]) {
    const v = await serieVentana({ cliente: cl, clave: '-Nven-' + n, pila });
    const k = ventanaDe(n);
    ok(v.ids.every(id => /^p\d\d$/.test(id)) && !revisarSerie(v.ids, n) && !revisarVentana(v.ids, k) && v.reinicios.length >= 2 && v.fugas.length === 0,
      `90 días, ${nombre} (${n} plantillas): sin repetir hasta agotar, ninguna vuelta empieza con una de las ${k} últimas que recibió (${v.reinicios.length} vueltas nuevas)${pila ? ' y «' + pila + '» nunca en la memoria de todos' : ''}`,
      revisarSerie(v.ids, n) + ' · ' + revisarVentana(v.ids, k) + ' · ' + v.fugas.join(' ') + ' · ' + v.ids.join(' '));
  }
  // C12 · Regenerar al final de la vuelta: si solo quedaba la que acababa de
  //       generar y no mandó, salía el MISMO texto. 90 días a las 17:00, de una
  //       a cuatro generaciones al día (2 minutos entre una y otra), se manda
  //       una de ellas (a veces ninguna): ninguna regeneración repite el texto
  //       de la anterior salvo que no haya otra (el diagnóstico lo dice: ya
  //       recibió todas las demás hace poco, están en su ventana o las
  //       descartó hoy). Con trato (30 plantillas), sin nombre seguro (10) y
  //       solo con nombre (12).
  for (const [nombre, cl, sem, n] of [['con trato', israel, 3, primerosTarde], ['sin nombre seguro', xiu, 5, 10], ['solo con nombre', lupe, 7, 12]]) {
    const r12 = await serieRegenerandoVariable({ cliente: cl, clave: '-Nreg90-' + sem, dias: 90, semilla: sem });
    const sinOtra = r12.iguales.filter(x => x.sinAlternativa).length;
    const conOtra = r12.iguales.filter(x => !x.sinAlternativa);
    const serie = revisarSerie(r12.recibidas, n);
    ok(r12.regeneraciones > 60 && conOtra.length === 0 && r12.sustitutas > 0 && r12.reinicios.length === 0 && (nombre !== 'con trato' || r12.iguales.length === 0) && !serie,
      `90 días regenerando, ${nombre}: ${r12.regeneraciones} regeneraciones, ninguna con el mismo texto que la anterior habiendo otra (${sinOtra} sin otra); al final de la vuelta, ${r12.sustitutas} veces una ya recibida en lugar de la misma (${r12.sustitutasMandadas} mandadas: las recibe otra vez); fuera de ellas, lo que recibió no repite antes de agotar y ninguna vuelta se reinicia con una pendiente`,
      conOtra.slice(0, 3).map(x => `día ${x.dia + 1}: ${x.id}`).join(' | ') + ' · ' + r12.reinicios.slice(0, 2).join(' | ') + ' · ' + serie);
  }
  // C13 · 50 clientes nuevos el mismo día (la cartera recién instalada): con el
  //       grupo forzado y el filtro de arranques de otros clientes, casi todos
  //       recibían p07 («Le habla…», el único arranque distinto del grupo): 12
  //       de 50. Ahora ese filtro solo se aplica si deja al menos 3; si no,
  //       manda lo que ve ESE cliente. Cinco días con clientes distintos.
  {
    const res = [];
    for (let k = 0; k < 5; k++) res.push(await diaDeNuevos({ dia: 40 + k, semilla: 11 + k }));
    const peor = Math.max(...res.map(r => r.max));
    const prom = res.reduce((a, r) => a + r.max, 0) / res.length;
    // El simulador directo (elegirPlantilla con la memoria de variedad) da lo mismo que el handler: lo usa D.
    const dir = await diaDeNuevos({ dia: 40, semilla: 11, directo: true });
    ok(res.every(r => r.fuera === 0) && peor <= 6 && prom <= 5 && res.every(r => (r.cuenta.p07 || 0) <= 6) && dir.ids.join() === res[0].ids.join(),
      `50 clientes nuevos el mismo día (cinco días): ninguna plantilla más de ${peor} veces (promedio del máximo ${prom.toFixed(1)}; al azar parejo entre 30 sería 4.7), p07 a lo más ${Math.max(...res.map(r => r.cuenta.p07 || 0))}`,
      res.map(r => r.top).join(' | ') + (dir.ids.join() === res[0].ids.join() ? '' : ' · el simulador directo no coincide: ' + dir.ids.slice(0, 8).join(' ') + ' / ' + res[0].ids.slice(0, 8).join(' ')));
  }
  // C11 · Otra cuenta en el historial del teléfono, escrita como sea.
  {
    const c = '#01-01-08624-0071816';
    const otras = ['#01-01-09305-2910652', '01-01-08624-00718160', '01010862400718160001', '0101-0930-5291-0652', '01 01 09305 2910652', '01.01.09305.2910652', '0101093052910652'];
    const mismas = ['#01-01-08624-0071816', '0101086240071816', '0101-0862-4007-1816', '01 01 08624 0071816', '*#01-01-08624-0071816*'];
    const ningunas = ['834 160 0611', '+52 1 834 160 0611', '528341600611', '8341600611', '$1,375.00', '12/8/2026', 'el 5 de octubre a las 17:30'];
    const frase = x => `Buenas tardes, le escribo por la cuenta ${x}, que me aparece con $1,375 de atraso. Mi teléfono es 834 160 0611.`;
    const mal = [...otras.filter(x => !B.traeOtraCuenta(frase(x), c)).map(x => 'no ve ' + x), ...mismas.filter(x => B.traeOtraCuenta(frase(x), c)).map(x => 've otra en ' + x),
                 ...ningunas.filter(x => B.traeOtraCuenta(frase(x), c)).map(x => 'cuenta en ' + x)];
    ok(mal.length === 0, 'otra cuenta en el historial del teléfono: 16 cifras, 2-2-5-8, 20 cifras, otros guiones, espacios o puntos (solo cifras, contra la de este cliente); nunca un teléfono, un monto o una fecha', mal.join(' | '));
    // traeLaCuenta compara cuentas completas, como traeOtraCuenta: nunca las dos a la vez.
    const malEsta = [...otras.filter(x => B.traeLaCuenta(frase(x), c)).map(x => 've la suya en ' + x), ...mismas.filter(x => !B.traeLaCuenta(frase(x), c)).map(x => 'no ve la suya en ' + x),
                     ...[...otras, ...mismas].filter(x => B.traeLaCuenta(frase(x), c) && B.traeOtraCuenta(frase(x), c)).map(x => 'las dos en ' + x)];
    ok(malEsta.length === 0 && B.traeLaCuenta('cuenta 12345', '12345') && !B.traeLaCuenta('cuenta 123456', '#7890'),
      'traeLaCuenta: la cuenta completa («01-01-08624-00718160» o 20 cifras que la contienen NO son la suya; con guiones, sin ellos o en negritas, sí); una cuenta corta, tal cual', malEsta.join(' | '));
    // Por el handler: Juan Humberto (el banco) 10:00 → el otro crédito del mismo teléfono por la v431 con su cuenta en 2-2-5-8 a las 10:40 → Juan 11:00: primer mensaje.
    const tel = '8345550888';
    const juan = clienteDe('JUAN HUMBERTO RAMIREZ SOTO', c, tel);
    const store = {};
    const r1 = await pedir(handler, crudoDe({ cliente: juan, clave: '-Notra', ahora: aLas(12, 10), store, hoja: { montoManual: '1375' } }));
    guardar(store, r1.js); enviar(store, juan, '-Notra', r1.js.final.texto, aLas(12, 10));
    agregarTurnoIA(memoria(store), 'tel:' + tel, 'gestor', 'Hola, buenas tardes, señorita Judith. Le escribo por su crédito 01-01-09305-02910652, con $709 pendientes. Quedo atento.', () => aLas(12, 10 + 40 / 60));
    const r2 = await pedir(handler, crudoDe({ cliente: juan, clave: '-Notra', ahora: aLas(12, 11), store, hoja: { montoManual: '1375' } }));
    ok(r1.js.final.banco.tipo === 'primer' && r2.js.final.banco.tipo === 'primer' && r2.js.final.texto.includes('*' + c + '*'),
      'Juan 10:00 → el otro crédito del teléfono con «01-01-09305-02910652» (2-2-5-8, por la v431) 10:40 → Juan 11:00: primer mensaje con su cuenta', r2.js.final.banco.tipo + ' · ' + r2.js.final.banco.porque);
    // El otro crédito con una cuenta que CONTIENE las cifras de la de Juan
    // («01-01-08624-00718160»): antes se leía como la de Juan y debajo salía su seguimiento.
    const store2 = {};
    const q1 = await pedir(handler, crudoDe({ cliente: juan, clave: '-Notra2', ahora: aLas(13, 10), store: store2, hoja: { montoManual: '1375' } }));
    guardar(store2, q1.js); enviar(store2, juan, '-Notra2', q1.js.final.texto, aLas(13, 10));
    agregarTurnoIA(memoria(store2), 'tel:' + tel, 'gestor', 'Hola, buenas tardes, señorita Judith. Le escribo por su crédito 01-01-08624-00718160, con $709 pendientes. Quedo atento.', () => aLas(13, 10 + 40 / 60));
    const q2 = await pedir(handler, crudoDe({ cliente: juan, clave: '-Notra2', ahora: aLas(13, 11), store: store2, hoja: { montoManual: '1375' } }));
    ok(q2.js.final.banco.tipo === 'primer' && q2.js.final.texto.includes('*' + c + '*'),
      'Juan 10:00 → el otro crédito con «01-01-08624-00718160» (contiene las cifras de la de Juan) 10:40 → Juan 11:00: primer mensaje con su cuenta', q2.js.final.banco.tipo + ' · ' + q2.js.final.banco.porque);
  }
  // C4 · 40 clientes el mismo día, uno tras otro, cada uno mandado.
  {
    const store = {}, filas = [];
    const nombres = ['ISRAEL MARTINEZ SOTO', 'MARIA GUADALUPE TORRES LUNA', 'XIUHTEC OCELOTL QUAUH', 'JUAN HUMBERTO RAMIREZ SOTO', 'JUDITH HERNANDEZ CRUZ', 'GUADALUPE SALAS RIOS',
                     'FRANCISCO JAVIER LUNA PEREZ', 'KARLA PATRICIA MORA DIAZ'];
    for (let i = 0; i < 40; i++) {
      const n = nombres[i % nombres.length];
      const cliente = clienteDe(n, `#01-01-0${8600 + i}-00${71000 + i}`, '83455' + String(10000 + i));
      const ahora = aLas(4, 9) + i * 12 * 60e3;
      const r = await pedir(handler, crudoDe({ cliente, clave: '-N40-' + i, ahora, store }));
      guardar(store, r.js);
      const t = r.js.final.texto;
      enviar(store, cliente, '-N40-' + i, t, ahora);
      const d = { yo: 'Angel Ubaldo', yoPila: 'Angel' };
      // La apertura como la guarda el servidor (el nombre del cliente, también sin trato, ya es NOMBRE): la que ve la selección.
      const b = r.js.final.banco || {};
      filas.push({ id: b.id || r.js.modelo, arr: B.arranqueDe(aperturaGuardada(store), d), t, sinFiltro1: grupoSinFiltro(b, 1), sinFiltro3: grupoSinFiltro(b, 3) });
    }
    ok(filas.every(f => /^p\d\d$/.test(f.id)), '40 clientes: todos del banco');
    // Con el grupo forzado («Buenas tardes, señor X.», casi todas «… Soy …»),
    // el filtro de arranques de otros clientes solo se aplica si deja al menos 3
    // (C13: si no, p07 salía a uno de cada cuatro clientes): ese cliente puede
    // repetir el arranque del anterior. Fuera de ese caso, nunca.
    const seguidos = filas.map((f, i) => (i && f.arr === filas[i - 1].arr ? f : null)).filter(Boolean);
    const seguidosOtros = seguidos.filter(f => !f.sinFiltro1);
    ok(seguidosOtros.length === 0 && seguidos.length <= 8,
      `40 clientes: ningún arranque igual al del cliente anterior salvo con el grupo forzado sin filtro (${seguidos.length} de 39, tope 8)`, seguidosOtros.map(f => f.id).join(' ') + ' · ' + filas.map(f => f.id).join(' '));
    // La mitad de los clientes con nombre seguro toma ya el grupo «Buenas tardes,
    // señor X.» (la mitad de sus plantillas; C7): con 40 clientes nuevos, alguno
    // repite una de las tres anteriores.
    const enTres = filas.map((f, i) => (filas.slice(Math.max(0, i - 3), i).some(g => g.arr === f.arr) ? f : null)).filter(Boolean);
    const tres = enTres.filter(f => !f.sinFiltro3).length;
    ok(tres <= 3 && enTres.length <= 16, `40 clientes: el arranque repite uno de los tres anteriores en ${tres} fuera del grupo forzado sin filtro (tope 3); con él, ${enTres.length} (tope 16)`);
    ok(filas.slice(1).every((f, i) => f.id !== filas[i].id), '40 clientes: nunca la última que salió a otro cliente', filas.map((f, i) => i && f.id === filas[i - 1].id ? `#${i} ${f.id}: «${filas[i - 1].arr}» / «${f.arr}»` : '').filter(Boolean).join(' | '));
    const distintos = new Set(filas.map(f => f.arr)).size;
    ok(distintos >= 8, `40 clientes: ${distintos} arranques distintos (la memoria de variedad guarda los tres últimos)`);
  }
  // C5 · el gestor es el del crudo (García usa el mismo APK).
  {
    const s = await serieDias({ cliente: israel, clave: '-Ngarcia', dias: 8, hora: 11, gestor: 'García' });
    ok(s.textos.every(t => /(Soy|Le habla|Le escribe|Mi nombre es) García, (soy )?gestor de cobranza de Banco Azteca\./.test(t) && !/Angel/.test(t)), 'con García: «Soy García, gestor de cobranza…», nunca «Angel»', s.textos.find(t => /Angel/.test(t) || !/García/.test(t)) || '');
  }
  // C6 · el alcance: dentro sale del banco, fuera sigue por la v431.
  {
    const dentro = [{}, { tono: 'suave' }, { extension: 'detallado' }, { etapa: 'seguimiento' }, { tono: 'suave', extension: 'detallado', etapa: 'seguimiento' }, { atraso: '15' }];
    const fuera = { 'Presión Alta': { tono: 'alta' }, 'Corto': { extension: 'corto' }, 'nota': { contexto: 'No me contestó la última vez' },
                    'oferta': { oferta: 'Liquida con $3,500 hasta el 10 de octubre' }, 'pago sugerido': { cifra: 'sugerido', pagoSugerido: '600' },
                    'alternativa': { solucion: 'parcial' }, 'líneas': { lineas: '4' }, 'teléfono': { telContacto: '8341234567' }, 'sin monto': { montoManual: '' },
                    'casilla apagada': { monto: false }, 'recado': { relacion: 'referencia', refTel: '8341112233', refNombre: 'Rosa', refContexto: 'es su hermana' },
                    'Saber qué pasó': { etapa: 'dialogo' }, 'notificación': { etapa: 'notificacion' } };
    const rd = [];
    for (const hoja of dentro) rd.push((await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nal', hoja, ahora: aLas(5, 12), store: {} }))).js.modelo);
    ok(rd.every(m => m === 'banco'), 'dentro del alcance (Suave/Media × Normal/Detallado × visita/«No sé si ya pagó», con o sin días): del banco', rd.join(' '));
    const rf = [];
    for (const [k, hoja] of Object.entries(fuera)) { const r = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nal', hoja, ahora: aLas(5, 12), store: {} })); if (r.js.modelo === 'banco') rf.push(k); }
    const ac = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nac', ahora: aLas(5, 12), store: {}, compromisos: { a1: { clienteKey: '-Nac', fecha: '2026-10-08', tipo: 'pago', monto: 500, estado: 'incumplido' } } }));
    if (ac.js.modelo === 'banco' || !/quedamos en un abono/i.test(JSON.stringify((ac.js.gestor || {}).fijas || ''))) rf.push('promesa incumplida');
    const sinGestor = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nsg', ahora: aLas(5, 12), store: {}, gestor: '' }));
    if (sinGestor.js.modelo === 'banco') rf.push('sin gestor');
    for (const h of [19, 20.4]) { const n = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nno', ahora: aLas(5, h), store: {} })); if (n.js.modelo === 'banco' || (n.js.final && n.js.final.banco)) rf.push('de noche (' + h + ')'); }
    ok(rf.length === 0, 'fuera del alcance (Alta, Corto, nota, oferta, sugerido, alternativa, líneas, teléfono, sin monto, casilla apagada, recado, Saber qué pasó, notificación, promesa incumplida, sin gestor, de noche): sigue por la v431', rf.join(', '));
    // Un nombre de una sola palabra sin trato («GARCIA», quizá un apellido): sin nombre, nunca «Hola, Garcia, …».
    {
      const store = {}, ids = [], textos = [];
      const garcia = clienteDe('GARCIA', '#01-01-08624-0012345', '8345550555');
      for (let i = 0; i < 12; i++) { const r = await pedir(handler, crudoDe({ cliente: garcia, clave: '-Ngar', ahora: aLas(5, 16) + i * 60e3, store })); guardar(store, r.js); ids.push(r.js.final.banco ? r.js.final.banco.id : r.js.modelo); textos.push(r.js.final.texto); }
      ok(ids.every(id => /^p\d\d$/.test(id) && B.PLANTILLAS.find(p => p.id === id).nombre === 'sin') && textos.every(t => !/Garc[ií]a/i.test(t)),
        'un nombre de una sola palabra sin trato («GARCIA»): solo las de la cuenta sin nombre, sin decirle «Garcia»', ids.join(' '));
    }
    // Una abreviatura sin trato («MA. DE JESUS LOPEZ» da la pila «Jesus»): sin nombre, nunca «Hola, Jesus, …».
    for (const nombre of ['MA. DE JESUS LOPEZ', 'LOPEZ GARCIA MA. DE JESUS', 'MA.DE JESUS LOPEZ']) {
      const store = {}, ids = [], textos = [];
      const cl = clienteDe(nombre, '#01-01-08624-0012399', '8345550556');
      for (let i = 0; i < 12; i++) { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-Nma', ahora: aLas(5, 16) + i * 60e3, store })); guardar(store, r.js); ids.push(r.js.final.banco ? r.js.final.banco.id : r.js.modelo); textos.push(r.js.final.texto); }
      ok(ids.every(id => /^p\d\d$/.test(id) && B.PLANTILLAS.find(p => p.id === id).nombre === 'sin') && textos.every(t => !/Jes[uú]s/i.test(t)),
        `«${nombre}» (abreviatura, sin trato): solo las de la cuenta sin nombre, nunca «Hola, Jesus, …»`, ids.join(' '));
    }
    // La pila que puede ser apellido (nombreInseguro), con trato: «DEL ANGEL
    // HERNANDEZ MARIA» daba «señor Angel». Sin nombre seguro: solo las diez de
    // la cuenta sin nombre, como él las escribió (con el gestor Carlos: ningún
    // «Angel» en el texto).
    for (const nombre of ['DEL ANGEL HERNANDEZ MARIA', 'DEL ANGEL CRUZ JUANA', 'HERNANDEZ ANGEL MARIA', 'ANGEL MARTHA LOPEZ']) {
      const store = {}, ids = [], textos = [];
      const cl = clienteDe(nombre, '#01-01-08624-0012396', '8345550559');
      for (let i = 0; i < 12; i++) { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-Nda', ahora: aLas(5, 16) + i * 60e3, store, gestor: 'Carlos Camacho' })); guardar(store, r.js); ids.push(r.js.final.banco ? r.js.final.banco.id : r.js.modelo); textos.push(r.js.final.texto); }
      ok(ids.every(id => /^p\d\d$/.test(id) && B.PLANTILLAS.find(p => p.id === id).nombre === 'sin') && textos.every(t => !/[AÁ]ngel|Mar[ií]a|Juana|Martha|señor/i.test(t)),
        `«${nombre}» (la pila puede ser apellido): sin nombre seguro, solo las de la cuenta sin nombre, nunca «señor Angel»`, ids.join(' ') + ' · ' + (textos.find(t => /[AÁ]ngel|señor/.test(t)) || '').slice(0, 60));
    }
    {
      const s8 = await serieDias({ cliente: clienteDe('MARIA DE JESUS LOPEZ', '#01-01-08624-0012398', '8345550557'), clave: '-Nmj', dias: 27, hora: 17, pila: 'Jesus' });
      ok(s8.textos.some(t => t.includes('señorita Maria de Jesus')) && s8.textos.every(t => !/Hola, Jesus/.test(t)) && s8.fugas.length === 0,
        '«MARIA DE JESUS LOPEZ» (sin abreviatura): «señorita Maria de Jesus», como siempre, y «Jesus» no se queda en la memoria de todos', s8.fugas.join(' '));
    }
    // Un nombre de pila de tres palabras con trato: la normalización deja «NOMBRE Lourdes»; el resto tampoco se queda en la memoria de todos.
    {
      const s3 = await serieDias({ cliente: clienteDe('MARIA DE LOURDES GARCIA LOPEZ', '#01-01-08624-0012397', '8345550558'), clave: '-Nlou', dias: 27, hora: 17, pila: 'Lourdes' });
      ok(s3.textos.some(t => t.includes('señorita Maria de Lourdes')) && s3.fugas.length === 0,
        '«señorita Maria de Lourdes»: ni «Lourdes» queda en la memoria de variedad, que es de todos los clientes', s3.fugas.join(' '));
    }
    // solo_prompt
    llamadasModelo = 0;
    const sp = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nsp', ahora: aLas(5, 12), store: {} }), { solo_prompt: true });
    ok(/^BANCO · [ps]\d\d$/.test(sp.js.systemPrompt) && sp.js.modelo === 'banco' && llamadasModelo === 0, 'solo_prompt enseña «BANCO · id» sin llamar al modelo', sp.js.systemPrompt);
    // El error cae a la v431 con el motivo en el diagnóstico (un gestor con cifra: la revisión del banco lo para).
    const er = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Ner', ahora: aLas(5, 12), store: {}, gestor: 'Angel 2' }));
    ok(er.js.modelo !== 'banco' && er.js.final && er.js.final.ok && er.js.final.banco && /cifra/.test(er.js.final.banco.error) && /BANCO DE ANGEL\n  falló: /.test(er.js.diagnostico || ''),
      'si el banco lanza, sale la v431 entera y el error va en el diagnóstico', (er.js.final && er.js.final.banco && er.js.final.banco.error) || er.js.modelo);
    // La memoria y el diagnóstico que escribe el banco.
    const mm = await pedir(handler, crudoDe({ cliente: lupita, clave: '-Nmm', ahora: aLas(5, 12), store: {} }));
    const pal = JSON.parse(mm.js.memoriaEscrita['iaPalancas:-Nmm'] || '[]');
    ok(Array.isArray(pal) && pal.length === 1 && pal[0][0] === 'banco:' + mm.js.final.banco.id && mm.js.memoriaEscrita['iaPrevMsg:-Nmm:visita'] === mm.js.final.texto.slice(0, 500) && !!mm.js.memoriaEscrita['iaVar:ficha'],
      'la memoria escrita: sus palancas con el id, el previo y la apertura (como con el modelo)', JSON.stringify(mm.js.memoriaEscrita).slice(0, 300));
    ok(/modelo: banco/.test(mm.js.diagnostico) && mm.js.diagnostico.includes('banco:' + mm.js.final.banco.id) && mm.js.diagnostico.includes('ángulo:   banco · ' + mm.js.final.banco.id), 'el diagnóstico dice «modelo: banco» y el id de la plantilla');
  }
  // C7 · La cartera usada (lo que la memoria nueva de C1 y C4 no enseña): 300
  //      clientes (6 con trato, 2 solo con nombre y 2 sin nombre seguro de cada
  //      10), 50 al día de 9:00 a 18:48, 6 días por semana, 8 semanas, todo
  //      mandado y una sola memoria (un teléfono).
  {
    const NOMBRES = ['ISRAEL MARTINEZ SOTO', 'MARIA GUADALUPE TORRES LUNA', 'JOSE LUIS PEREZ GARZA', 'HERNANDEZ CRUZ JUDITH', 'CRUZ LOPEZ ALEJANDRA', 'PEREZ GARZA JOSE LUIS',
                     'GUADALUPE SALAS RIOS', 'JESUS ANTONIO REYES', 'XIUHTEC OCELOTL QUAUH', 'DIAZ VEGA MA DE XOCHI'];
    const clase = i => (i % 10 < 6 ? 'trato' : i % 10 < 8 ? 'nombre' : 'sin');
    const cartera = Array.from({ length: 300 }, (_, i) => ({ i, clase: clase(i), c: clienteDe(NOMBRES[i % 10], String(1010862400000000 + i * 7919), '834' + String(5000000 + i)), clave: '-Ncart' + i, ids: [], textos: [] }));
    let az = 12345; const rnd = () => { az = (az * 1103515245 + 12345) >>> 0; return az / 4294967296; };
    const store = {}, porSemana = [], llamadasAntes = llamadasModelo, aperturasC7 = [];
    let fuera = 0;
    for (let sem = 0; sem < 8; sem++) for (let dd = 0; dd < 6; dd++) {
      const hoy = cartera.slice(dd * 50, dd * 50 + 50).sort(() => rnd() - 0.5);
      const delDia = [];
      for (let j = 0; j < hoy.length; j++) {
        const cl = hoy[j], ahora = aLas(28 + sem * 7 + dd, 9 + j * 0.2);
        const r = await pedir(handler, crudoDe({ cliente: cl.c, clave: cl.clave, ahora, store, hoja: { montoManual: String(800 + cl.i) } }));
        guardar(store, r.js);
        const t = r.js.final.texto;
        enviar(store, cl.c, cl.clave, t, ahora);
        if (r.js.modelo !== 'banco') { fuera++; continue; }
        cl.ids.push(r.js.final.banco.id); cl.textos.push(t);
        const arr = B.arranqueDe(aperturaGuardada(store), { yo: 'Angel Ubaldo', yoPila: 'Angel' });
        aperturasC7.push(arr);
        porSemana[sem] = porSemana[sem] || { n: 0, tres: 0, tresOtros: 0, porClase: { trato: 0, nombre: 0, sin: 0 } };
        porSemana[sem].n++;
        if (delDia.slice(-3).includes(arr)) { porSemana[sem].tres++; porSemana[sem].porClase[cl.clase]++; if (!grupoSinFiltro(r.js.final.banco)) porSemana[sem].tresOtros++; }
        delDia.push(arr);
      }
    }
    const repetidas = cartera.filter(cl => new Set(cl.ids).size !== cl.ids.length).length;
    const seguidos = k => { const cs = cartera.filter(cl => cl.clase === k); const n = cs.reduce((a, cl) => a + cl.ids.length - 1, 0); const m = cs.reduce((a, cl) => a + arranquesSeguidos(cl.textos).length, 0); return { m, n, pct: 100 * m / n }; };
    const st = seguidos('trato'), sn = seguidos('nombre'), ss = seguidos('sin');
    ok(fuera === 0 && llamadasModelo === llamadasAntes && cartera.every(cl => cl.ids.length === 8), `cartera: 2,400 mensajes, todos del banco y sin modelo (${fuera} fuera)`);
    ok(repetidas === 0, `cartera: ningún cliente recibió dos veces la misma plantilla en sus 8 mensajes (${repetidas} clientes)`);
    ok(st.pct + sn.pct <= 2 && st.pct <= 1 && sn.pct <= 1, `cartera: el mismo arranque en dos mensajes seguidos al mismo cliente: con trato ${st.m}/${st.n}, solo nombre ${sn.m}/${sn.n} (tope 1%); sin nombre seguro ${ss.m}/${ss.n} (sus 10 plantillas tienen 4 arranques)`);
    const tot = porSemana.reduce((a, x) => a + x.tres, 0), totN = porSemana.reduce((a, x) => a + x.n, 0);
    const totOtros = porSemana.reduce((a, x) => a + x.tresOtros, 0);
    console.log('    arranque repetido entre los 3 mensajes anteriores del día, por semana (trato / solo nombre / sin nombre):');
    console.log('    ' + porSemana.map((x, k) => `s${k + 1} ${x.tres}/${x.n} (${x.porClase.trato}/${x.porClase.nombre}/${x.porClase.sin})`).join(' · '));
    // Lo que no se puede: con nombre seguro, la mitad de sus primeros mensajes
    // abre «Buenas tardes, señor X. Soy Angel…, gestor de cobranza de Banco
    // Azteca.» (las suyas con trato más las diez de la cuenta sin nombre, que
    // ahora lo nombran: 13 de 30 con el mismo arranque). Y lo que ve ESE
    // cliente manda sobre lo que ve el gestor entre clientes: cada uno alterna
    // ese grupo (C8). El piso: si la apertura más común es la fracción f de los
    // mensajes del día, aun repartida a la perfección repite una de las tres
    // anteriores en f − 1/4 de ellos; el gestor recorre su ruta en el orden que
    // sea. Con la mitad de los clientes a cada paso (su semilla) se reparte
    // pareja por semana: sin eso, una semana todos la recibían (53%) y la
    // otra nadie.
    const conteo = {};
    for (const a of aperturasC7) conteo[a] = (conteo[a] || 0) + 1;
    const f = Math.max(...Object.values(conteo)) / totN;
    const peor = Math.max(...porSemana.map(x => x.tres / x.n));
    // Medido (v432 r4): 20.8% en total y 35% la peor semana; sin el paso por
    // semilla, 24.8% y 70% (una semana sí y otra no). Pregunta para Angel: más
    // ejemplos que no abran «Buenas tardes, señor X. Soy…» lo bajarían.
    // v432 r5: con el grupo forzado el filtro de arranques de otros clientes
    // solo se aplica si deja al menos 3 (C13: si no, p07 se amontonaba): esos
    // clientes pueden repetir el arranque de uno de los tres anteriores. Fuera
    // de ese caso, casi nunca (medido: 0.3%; tope 2%); con él, 30% (medido:
    // 28%, antes 20.8%: es el precio de no amontonar p07).
    ok(totOtros <= 0.02 * totN && tot <= 0.30 * totN && peor <= 0.42,
      `cartera: arranque repetido entre los 3 anteriores del día: ${totOtros}/${totN} fuera del grupo forzado sin filtro (${(100 * totOtros / totN).toFixed(1)}%, tope 2%), en total ${tot} (${(100 * tot / totN).toFixed(1)}%, tope 30%; la apertura más común es el ${(100 * f).toFixed(0)}% de los mensajes: aun repartida a la perfección, ${(100 * Math.max(0, f - 0.25)).toFixed(1)}%), la peor semana ${(100 * peor).toFixed(0)}% (tope 42%)`);
  }
  // C8 · El mismo cliente a lo largo de su vuelta (lo que C7, con 8 mensajes por
  //      cliente, no alcanza): 60 clientes (8 con trato y 2 sin nombre seguro de
  //      cada 10), 10 al día, 180 días: 30 mensajes a cada uno, una sola memoria.
  //      Lo que ve el cliente arriba en WhatsApp no se repite dos veces seguidas
  //      (casi nunca), nunca tres; ninguna vuelta se reinicia sin agotar.
  {
    const NOMBRES = [['ISRAEL MARTINEZ SOTO', 't'], ['MARIA GUADALUPE TORRES LUNA', 't'], ['JOSE LUIS PEREZ GARZA', 't'], ['KARLA PATRICIA MORA DIAZ', 't'], ['ROSA ELENA VEGA', 't'],
                     ['JUAN CARLOS RAMOS', 't'], ['XIUHTEC OCELOTL QUAUH', 's'], ['GARCIA', 's'], ['MIGUEL ANGEL SALAS', 't'], ['LETICIA MORALES', 't']];
    const cs = Array.from({ length: 60 }, (_, i) => { const [n, k] = NOMBRES[i % 10]; return { k, cl: clienteDe(n, `#01-01-0${8600 + (i % 9)}-00${71000 + i * 31}`, '83477' + String(10000 + i)), clave: '-Nc8-' + i, textos: [], ids: [], reinicios: [] }; });
    const store = {};
    let az = 7; const rnd = () => (az = (az * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    let fuera = 0;
    for (let dd = 0; dd < 180; dd++) {
      const hoy = cs.slice((dd * 10) % 60, (dd * 10) % 60 + 10).sort(() => rnd() - 0.5);
      for (let j = 0; j < hoy.length; j++) {
        const c = hoy[j], ahora = aLas(dd, 9.5 + j * 0.9);
        const r = await pedir(handler, crudoDe({ cliente: c.cl, clave: c.clave, ahora, store }));
        guardar(store, r.js);
        if (r.js.modelo !== 'banco') { fuera++; continue; }
        c.textos.push(r.js.final.texto); c.ids.push(r.js.final.banco.id);
        const rr = revisarReinicio(r.js.final.banco);
        if (rr) c.reinicios.push(`${c.cl.nombre} #${c.ids.length} ${rr}`);
        enviar(store, c.cl, c.clave, r.js.final.texto, ahora);
      }
    }
    const medir = k => {
      const cc = cs.filter(c => c.k === k);
      const pares = cc.reduce((a, c) => a + c.textos.length - 1, 0);
      const frase = cc.reduce((a, c) => a + frasesSeguidas(c.textos).length, 0);
      const arranque = cc.reduce((a, c) => a + arranquesSeguidos(c.textos).length, 0);
      let tres = 0;
      for (const c of cc) { const f = c.textos.map(t => B.primeraFraseDe(t, { yo: 'Angel Ubaldo', yoPila: 'Angel' })); for (let i = 2; i < f.length; i++) if (f[i] === f[i - 1] && f[i] === f[i - 2]) tres++; }
      return { pares, frase, arranque, tres, pct: x => (100 * x / pares).toFixed(1) + '%' };
    };
    const t = medir('t'), sn = medir('s');
    const reinicios = cs.flatMap(c => c.reinicios);
    ok(fuera === 0 && cs.every(c => c.ids.length === 30), `30 mensajes del banco a cada uno de los 60 clientes (${fuera} fuera)`);
    ok(t.frase <= 0.02 * t.pares && t.arranque <= 0.02 * t.pares && t.tres === 0 && sn.frase <= 0.06 * sn.pares && sn.arranque <= 0.06 * sn.pares && sn.tres === 0,
      `la misma primera frase dos veces seguidas al mismo cliente: con trato ${t.frase}/${t.pares} (${t.pct(t.frase)}; el arranque entero ${t.arranque}), tope 2%; sin nombre seguro ${sn.frase}/${sn.pares} (${sn.pct(sn.frase)}; el arranque ${sn.arranque}), tope 6%; tres seguidas, ${t.tres + sn.tres}`);
    ok(reinicios.length === 0, 'ninguna vuelta se reinicia sin agotar', reinicios.slice(0, 3).join(' | '));
  }
  // El reparto del orden: ninguna plantilla sale primera más del doble de lo parejo.
  {
    const ids = B.PLANTILLAS.filter(p => p.tipo === 'primer' && !p.franja).map(p => p.id);
    const r = revisarReparto(B.primeraPorSemilla, ids);
    ok(!r.mal, `el orden reparte parejo: con 20,000 semillas, cada plantilla sale primera entre ${r.min} y ${r.max} (lo parejo, ${r.parejo})`);
  }
  // La última que salió a otro cliente no vacía la vuelta: al cliente le falta
  // solo p11 y el anterior recibió p05 (su apertura guardada también es prefijo
  // de p11 y p19): sale p11, sin reinicio.
  {
    const d = { ...dHombreTarde };
    const disp = B.PLANTILLAS.filter(p => p.tipo === 'primer' && !B.noDisponible(p, d)).map(p => p.id);
    const otro = { ...CLIENTES_B.mujer, franja: 'tarde', hora: 17, yo: 'Angel Ubaldo', yoPila: 'Angel' };
    const ap05 = variedadConTextoIA({ a: [], c: [] }, B.renderPlantilla(pid('p05'), otro)).a[0];
    const m = { ciclo: disp.filter(id => id !== 'p11'), idsPalancas: [], previo: '', enviados: [], aperturas: [ap05], desdeCliente: [] };
    const el = B.elegirPlantilla({ d, m, tipo: 'primer', semilla: d.cuenta, fecha: '2026-10-05' });
    ok(el.plantilla.id === 'p11' && !el.diag.reinicio && el.diag.deOtroCliente.includes('p11') && !revisarReinicio(el.diag),
      'la última que salió a otro cliente no reinicia la vuelta: le falta solo p11 y el anterior recibió p05 → p11, sin reinicio', `${el.plantilla.id} · reinicio ${el.diag.reinicio} · deOtro ${el.diag.deOtroCliente.join(',')}`);
  }

}

// ── D · PRUEBAS NEGATIVAS (tienen que salir en rojo) ──────────────────
console.log('\nD · pruebas negativas plantadas');
const dM = { ...CLIENTES_B.mujer, franja: 'tarde', anteriorHoy: true, yo: 'Angel Ubaldo', yoPila: 'Angel' };
const dH = { ...CLIENTES_B.hombre, franja: 'tarde', anteriorHoy: true, yo: 'Angel Ubaldo', yoPila: 'Angel' };
const p01 = B.PLANTILLAS[0];
{
  let atrapado = false;
  try { B.renderPlantilla({ ...p01, t: p01.t.replace('{monto}', '{montto}') }, dH); } catch (e) { atrapado = /quedó vacío/.test(e.message); }
  const conHueco = B.renderPlantilla(p01, dH).replace('su cuenta', 'su {cuenta}');
  ok(atrapado && B.verificarTextoBanco(conHueco, dH, 'primer').some(m => /hueco suelto/.test(m)), 'un hueco suelto: el render lanza y la revisión lo caza');
}
{
  const t = B.renderPlantilla(conGenero, dM);
  const plantado = t.replace('localizarla', 'localizarle');
  ok(t !== plantado && B.verificarTextoBanco(t, dM, 'primer').length === 0 && B.verificarTextoBanco(plantado, dM, 'primer').some(m => /localizarle/.test(m)), '«señorita» con «localizarle»: la revisión lo caza');
  const alReves = B.renderPlantilla(conGenero, dH).replace('localizarle', 'localizarla');
  ok(B.verificarTextoBanco(alReves, dH, 'primer').some(m => /localizarla/.test(m)), '«señor» con «localizarla»: también');
  ok(B.verificarTextoBanco(B.renderPlantilla(p01, dH).replace('señor Israel', 'señorita Israel'), dH, 'primer').some(m => /trato/.test(m)), 'el trato que no es el del cliente: también');
}
{
  const plantada = await serieDias({ cliente: israel, clave: '-Nrep', dias: 12, hora: 17, guardarMemoria: false });
  const r = revisarSerie(plantada.ids, primerosTarde);
  ok(!!r, 'una serie que repite (la memoria no se guarda): la revisión de la serie la caza', r || plantada.ids.join(' '));
  ok(!!revisarSerie(['p01', 'p02', 'p01'], 27) && !revisarSerie(['p01', 'p02', 'p03'], 3) && !revisarSerie(['p01', 'p02', 'p01'], 2), 'la revisión de la serie: repetir antes de agotar es rojo; después de agotar, no');
}
{
  const e = EJ[0], p = B.PLANTILLAS[0];
  const cambiada = B.renderPlantilla(p, datosDeEjemplo(p)).replace('escribirle personalmente', 'escribirle en persona');
  ok(cambiada !== conSusCambios(e.texto).t, 'una palabra cambiada a su texto: la fidelidad la caza');
  const sinNegritas = conSusCambios(e.texto).t.replace(/\*/g, '');
  ok(B.verificarTextoBanco(sinNegritas, { ...B.CLIENTES_DE_EJEMPLO.jh, franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel' }, 'primer').some(m => /fuera de negritas/.test(m)), 'la cuenta y el monto sin negritas: la revisión lo caza');
  const t = B.renderPlantilla(p01, dH);
  ok(B.verificarTextoBanco(t.replace(/(Que tenga [^.]*\.)$/, '*$1*'), dH, 'primer').some(m => /negritas en algo/.test(m)), 'la despedida en negritas: la revisión lo caza');
  ok(B.verificarTextoBanco(t.replace('*$1,533', '**$1,533'), dH, 'primer').length > 0, 'un doble asterisco: la revisión lo caza');
  ok(B.verificarTextoBanco(t + ' Controla Mx.', dH, 'primer').some(m => /Controla/.test(m)), '«Controla»: la revisión lo caza');
  ok(B.verificarTextoBanco(t.replace('escribirle personalmente', 'escribirle personalmente 3 veces'), dH, 'primer').some(m => /cifra/.test(m)), 'una cifra que no es del caso: la revisión la caza');
  ok(B.verificarTextoBanco(t.replace('*$1,533 de atraso*', '*$1,553 de atraso*'), dH, 'primer').length > 0, 'un monto que no es el capturado: la revisión lo caza');
  ok(B.verificarTextoBanco(t.replace('Buenas tardes', 'Buenos días'), dH, 'primer').some(m => /saludo/.test(m)), 'el saludo de otra hora: la revisión lo caza');
  ok(B.verificarTextoBanco(t.replace('una excelente tarde', 'una excelente noche'), dH, 'primer').some(m => /despedida/.test(m)), 'la despedida de otra hora: la revisión la caza');
  ok(B.verificarTextoBanco(t, { ...dH, yo: 'García', yoPila: 'García' }, 'primer').some(m => /gestor|Angel/.test(m)), '«Angel» con el gestor García: la revisión lo caza');
  ok(B.verificarTextoBanco(t.replace(', gestor de cobranza de Banco Azteca.', ', de Banco Azteca.'), dH, 'primer').some(m => /gestor de cobranza/.test(m)), 'sin «gestor de cobranza»: la revisión lo caza');
}
{
  // Un texto de la tarde («Hoy voy a estar trabajando…») que sale de noche.
  const t17 = B.renderPlantilla(pid('p17'), { ...dM, hora: 17 });
  ok(B.verificarTextoBanco(t17, { ...dM, franja: 'noche', hora: 20 }, 'primer').length > 0, 'p17 («Hoy voy a estar trabajando cerca de su domicilio…») a las 20:24: la revisión lo caza');
  // «hace un momento» diez horas después.
  const s01t = B.renderPlantilla(pid('s01'), dH);
  ok(revisarMomento([{ id: 's01', texto: s01t, minutos: 600 }]).length === 1 && !!B.noDisponible(pid('s01'), { ...dH, hora: 18, minutos: 600 }) && !B.noDisponible({ ...pid('s01'), hoy: 1e9 }, { ...dH, hora: 18, minutos: 600 }),
    '«hace un momento» diez horas después: la revisión lo caza (y sin el tope saldría)');
  // Un seguimiento al otro crédito del mismo teléfono: sin su cuenta ni su monto.
  ok(!!revisarCredito({ id: 's02', tipo: 'seguimiento', texto: B.renderPlantilla(pid('s02'), dH), cuenta: dH.cuenta, monto: B.dineroBanco(dH.monto), cuentaHoy: false }),
    'un seguimiento al otro crédito del mismo teléfono (sin su cuenta ni su monto): la revisión lo caza');
  // El mismo arranque dos veces seguidas al mismo cliente.
  const t01 = B.renderPlantilla(pid('p01'), dH), t05 = B.renderPlantilla(pid('p05'), dH), t04 = B.renderPlantilla(pid('p04'), dH);
  ok(arranquesSeguidos([t01, t05]).length === 1 && arranquesSeguidos([t01, t04]).length === 0, 'el mismo arranque dos veces seguidas al mismo cliente (p01 → p05): la revisión lo caza');
  // El orden viejo (la id al final del hash): sesgado.
  const ids = B.PLANTILLAS.filter(p => p.tipo === 'primer' && !p.franja).map(p => p.id);
  const viejo = (xs, sem) => xs.slice().sort((a, b) => (B.fnv(sem + '|' + a) - B.fnv(sem + '|' + b)) || (a < b ? -1 : 1))[0];
  const rv = revisarReparto(viejo, ids);
  ok(rv.mal, `el orden viejo (la id al final del hash): la revisión del reparto lo caza (sale primera entre ${rv.min} y ${rv.max})`);
  // El nombre en la memoria de todos: la revisión de C1 lo caza y variedadSinNombreBanco lo quita.
  const mem = { 'iaVar:ficha': JSON.stringify({ a: ['Hola, Israel, buenas tardes. Soy Angel, gestor de cobranza de Banco Azteca. Estoy revisando los domicilios que voy a v'], c: ['Que tenga un excelente día.'] }) };
  const limpia = B.variedadSinNombreBanco(mem, 'Israel');
  ok(mem['iaVar:ficha'].includes('Israel') && !limpia['iaVar:ficha'].includes('Israel') && limpia['iaVar:ficha'].includes('Hola, NOMBRE, buenas tardes') && B.variedadSinNombreBanco(mem, 'Isra') === mem,
    '«Hola, Israel, …» en la memoria de todos: la revisión lo caza y se cambia por NOMBRE (solo la palabra entera)');
  // El resto de un nombre de tres palabras («señorita NOMBRE Lourdes») en la memoria de todos.
  const memL = { 'iaVar:ficha': JSON.stringify({ a: ['Buenas tardes, señorita NOMBRE Lourdes. Soy Angel Ubaldo, gestor de cobranza de Banco Azteca. Hoy voy a estar trabajando por s'], c: [] }) };
  const limpiaL = B.variedadSinNombreBanco(memL, 'Maria de Lourdes');
  ok(memL['iaVar:ficha'].includes('Lourdes') && !limpiaL['iaVar:ficha'].includes('Lourdes') && limpiaL['iaVar:ficha'].includes('señorita NOMBRE. Soy'),
    '«señorita NOMBRE Lourdes» (lo que deja la normalización) en la memoria de todos: la revisión lo caza y se cambia por NOMBRE');
}
{
  // El teléfono compartido y el tope, con la decisión de la ronda anterior
  // (seguimiento si hoy hubo un mensaje con esta cuenta, sin mirar lo que vino
  // después ni cuánto hace) y con la de ahora sin el tope.
  const { ahoraLocal } = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
  const juanD = { trato: 'señor', nombre: 'Juan Humberto', cuenta: '#01-01-08624-0071816', monto: 1375, franja: 'manana', hora: 9, yo: 'Angel Ubaldo', yoPila: 'Angel' };
  const judithD = { trato: 'señorita', nombre: 'Judith', cuenta: '#01-01-09305-2910652', monto: 709, franja: 'manana', hora: 10, yo: 'Angel Ubaldo', yoPila: 'Angel' };
  const t9 = aLas(11, 9), t1040 = aLas(11, 10 + 40 / 60), t11 = aLas(11, 11);
  const desde = [{ quien: 'gestor', texto: B.renderPlantilla(pid('p25'), juanD), fecha: t9 }, { quien: 'gestor', texto: B.renderPlantilla(pid('p03'), judithD), fecha: t1040 }];
  const fecha = ahoraLocal(new Date(t11)).fecha;
  const deHoy = t => ahoraLocal(new Date(Number(t.fecha))).fecha === fecha;
  const viejo = desde.some(t => deHoy(t) && B.traeLaCuenta(t.texto, juanD.cuenta)) ? 'seguimiento' : 'primer';
  const nuevo = B.decidirTipo({ desdeCliente: desde, cuenta: juanD.cuenta, fecha, ahoraMs: t11 }).tipo;
  const envios = [{ cuenta: juanD.cuenta, ahora: t9 }, { cuenta: judithD.cuenta, ahora: t1040 }];
  ok(viejo === 'seguimiento' && !!revisarTelefono(envios, { id: 's01', tipo: viejo, cuenta: juanD.cuenta, ahora: t11 }) && nuevo === 'primer' && !revisarTelefono(envios, { tipo: nuevo, cuenta: juanD.cuenta, ahora: t11 }),
    'Juan 9:00 → Judith 10:40 → Juan 11:00 con la decisión de la ronda anterior (seguimiento debajo del mensaje de Judith): la revisión lo caza; la de ahora da primer mensaje');
  const t17 = aLas(16, 17), t1702 = aLas(16, 17 + 2 / 60);
  const solo = [{ quien: 'gestor', texto: B.renderPlantilla(pid('p01'), { ...juanD, franja: 'tarde', hora: 17 }), fecha: t17 }];
  const f17 = ahoraLocal(new Date(t1702)).fecha;
  const sinTope = B.decidirTipo({ desdeCliente: solo, cuenta: juanD.cuenta, fecha: f17, ahoraMs: t1702, tope: 0 }).tipo;
  const conTope = B.decidirTipo({ desdeCliente: solo, cuenta: juanD.cuenta, fecha: f17, ahoraMs: t1702 }).tipo;
  ok(sinTope === 'seguimiento' && !!revisarTelefono([{ cuenta: juanD.cuenta, ahora: t17 }], { id: 's30', tipo: sinTope, cuenta: juanD.cuenta, ahora: t1702 }) && conTope === 'primer',
    'sin el tope, a los 2 minutos del primer mensaje (regresó de WhatsApp sin enviar) sale seguimiento: la revisión lo caza; con el tope, primer mensaje');
  // La misma primera frase con distinto arranque (p29 → p11): la revisión por arranque no la ve, la de la primera frase sí.
  const t29 = B.renderPlantilla(pid('p29'), dH), t11b = B.renderPlantilla(pid('p11'), dH);
  ok(arranquesSeguidos([t29, t11b]).length === 0 && frasesSeguidas([t29, t11b]).length === 1 && frasesSeguidas([t29, B.renderPlantilla(pid('p04'), dH)]).length === 0,
    '«Buenas tardes, señor Israel. Soy…» → «Buenas tardes, señor Israel. ¿Cómo está? Soy…» (p29 → p11): la revisión de la primera frase lo caza');
  ok(!!revisarReinicio({ reinicio: true, enVuelta: 26, disponibles: 27 }) && !revisarReinicio({ reinicio: true, enVuelta: 27, disponibles: 27 }) && !revisarReinicio({ reinicio: false, enVuelta: 26, disponibles: 27 }),
    'una vuelta que se reinicia con una pendiente: la revisión lo caza');
}

{
  // Las diez de la cuenta sin nombre como él las escribió, a un cliente con nombre seguro.
  const p03viejo = B.renderPlantilla(pid('p03'), { ...dH, trato: '', nombre: '' });
  ok(B.verificarTextoBanco(p03viejo, dH, 'primer').some(m => /saludo sin su nombre/.test(m)) && B.verificarTextoBanco(B.renderPlantilla(pid('p03'), dH), dH, 'primer').length === 0,
    'p03 sin el nombre («Buenas tardes. Soy…») a un cliente con nombre seguro: la revisión lo caza');
  // «Hola, Israel, …» (p08 como él lo escribió a Judith) a un señor.
  const p08viejo = B.renderPlantilla(pid('p08'), dH).replace('Hola, señor Israel,', 'Hola, Israel,');
  ok(B.verificarTextoBanco(p08viejo, dH, 'primer').some(m => /sin su trato/.test(m)) && B.verificarTextoBanco(B.renderPlantilla(pid('p08'), dM), dM, 'primer').length === 0,
    '«Hola, Israel, buenas tardes.» al señor: la revisión lo caza (a la señorita, «Hola, Maria Guadalupe, …» como él lo escribió, no)');
  // p07 con la restricción vieja (solo en la mañana, antes de las 11:00): la tarde no lo tendría.
  const p07viejo = { ...pid('p07'), franja: 'manana' };
  ok(!!B.noDisponible(p07viejo, { ...dH9, franja: 'tarde', hora: 17 }) && !B.noDisponible(pid('p07'), { ...dH9, franja: 'tarde', hora: 17 }),
    'p07 con la restricción vieja a la mañana: en la tarde no saldría (la revisión de las franjas lo caza)');
  // traeOtraCuenta de la ronda anterior (solo 2-2-5-7): no veía el otro crédito en 2-2-5-8 ni en 20 cifras.
  const viejaOtra = (t, c) => [...String(t).replace(/\*/g, '').matchAll(/(?<!\d)\d{2}\D?\d{2}\D?\d{5}\D?\d{7}(?!\d)/g)].some(x => x[0].replace(/\D/g, '') !== String(c).replace(/\D/g, ''));
  const juanC = '#01-01-08624-0071816', judith2258 = 'Le escribo por su crédito 01-01-09305-02910652, con $709 pendientes.';
  ok(!viejaOtra(judith2258, juanC) && !viejaOtra('cuenta 01010862400718160001', juanC) && B.traeOtraCuenta(judith2258, juanC) && B.traeOtraCuenta('cuenta 01010862400718160001', juanC),
    'la cuenta del otro crédito en 2-2-5-8 o en 20 cifras: la búsqueda vieja no la veía; la de ahora, sí');
  const { ahoraLocal } = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
  const t9 = aLas(11, 9), t1040 = aLas(11, 10 + 40 / 60), t11 = aLas(11, 11), fecha = ahoraLocal(new Date(t11)).fecha;
  const desde = [{ quien: 'gestor', texto: B.renderPlantilla(pid('p25'), { trato: 'señor', nombre: 'Juan Humberto', cuenta: juanC, monto: 1375, franja: 'manana', hora: 9, yo: 'Angel Ubaldo', yoPila: 'Angel' }), fecha: t9 },
                 { quien: 'gestor', texto: 'Buenos días, señorita Judith. ' + judith2258, fecha: t1040 }];
  const viejo = desde.slice(1).some(x => viejaOtra(x.texto, juanC)) ? 'primer' : 'seguimiento';
  const envios = [{ cuenta: juanC, ahora: t9 }, { cuenta: '01-01-09305-02910652', ahora: t1040 }];
  ok(viejo === 'seguimiento' && !!revisarTelefono(envios, { id: 's05', tipo: viejo, cuenta: juanC, ahora: t11 }) && B.decidirTipo({ desdeCliente: desde, cuenta: juanC, fecha, ahoraMs: t11 }).tipo === 'primer',
    'Juan 9:00 → el otro crédito en 2-2-5-8 10:40 → Juan 11:00 con la búsqueda vieja: seguimiento debajo del otro crédito (la revisión lo caza); la de ahora da primer mensaje');
  ok(!!revisarVentana(['p01', 'p02', 'p03', 'p01'], 3) && !revisarVentana(['p01', 'p02', 'p03', 'p04', 'p01'], 3), 'la revisión de la ventana: repetir una de las k últimas es rojo; después, no');
}
{
  // v432 r5 · Los nombres: la regla anterior (sin nombreInseguro, y la
  // abreviatura solo con el punto al final) nombraba a quien no debe.
  const viejoDudoso = n => { const w = String(n).trim().split(/\s+/); return w.length <= 1 || w.some(x => /^[A-ZÁÉÍÓÚÑ]{1,4}\.$/i.test(x) || /^(MA|J|M)$/i.test(x)); };
  const nombreViejo = n => { const { saludo, trato } = saludoYTrato(n); const nom = (trato || !viejoDudoso(n)) ? saludo : ''; return { trato: nom ? trato : '', nombre: nom }; };
  const nombreNuevo = n => { const { saludo, trato } = saludoYTrato(n); const nom = !B.nombreInseguro(n, saludo, trato) && (trato || !B.nombreDudoso(n)) ? saludo : ''; return { trato: nom ? trato : '', nombre: nom }; };
  const dN = (n, f) => ({ ...f(n), cuenta: '#01-01-08624-0012396', monto: 980, franja: 'tarde', hora: 17, yo: 'Carlos Camacho', yoPila: 'Carlos' });
  const armar = (n, f) => { const d = dN(n, f); const p = B.PLANTILLAS.find(x => x.tipo === 'primer' && !B.noDisponible(x, d) && x.nombre !== 'sin') || pid('p03'); return B.renderPlantilla(d.nombre ? p : pid('p03'), d); };
  const caza = NOMBRES_INSEGUROS.filter(n => revisarSinNombre(armar(n, nombreViejo), n));
  const limpio = NOMBRES_INSEGUROS.filter(n => revisarSinNombre(armar(n, nombreNuevo), n));
  ok(caza.length >= NOMBRES_INSEGUROS.length - 1 && caza.includes('DEL ANGEL HERNANDEZ MARIA') && caza.includes('MA.DE JESUS LOPEZ') && limpio.length === 0,
    `«DEL ANGEL HERNANDEZ MARIA» → «Buenas tardes, señor Angel.», «MA.DE JESUS LOPEZ» → «Hola, Jesus, …» con la regla anterior: la revisión del saludo lo caza (${caza.length} de ${NOMBRES_INSEGUROS.length}); con la de ahora, ninguno`,
    `caza: ${caza.join(', ')} · con la de ahora: ${limpio.map(n => revisarSinNombre(armar(n, nombreNuevo), n)).join(' | ')}`);
  ok(!viejoDudoso('MA.DE JESUS LOPEZ') && B.nombreDudoso('MA.DE JESUS LOPEZ'), '«MA.DE JESUS LOPEZ» (abreviatura pegada): la regla anterior no la veía; la de ahora, sí');
}
{
  // v432 r5 · traeLaCuenta de la ronda anterior (todas las cifras del texto
  // juntas, la cuenta como subcadena) y decidirTipo sin la regla de lo que va
  // después del mensaje con la cuenta.
  const { ahoraLocal } = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
  const juanC = '#01-01-08624-0071816', judithC = '#01-01-08624-00718160';
  const traeLaVieja = (t, c) => String(t).replace(/\D/g, '').includes(String(c).replace(/\D/g, ''));
  const conLaOtra = 'Hola, buenas tardes, señorita Judith. Le escribo por su crédito 01-01-08624-00718160, con $709 pendientes. Quedo atento.';
  ok(traeLaVieja(conLaOtra, juanC) && B.traeOtraCuenta(conLaOtra, juanC) && !B.traeLaCuenta(conLaOtra, juanC),
    '«01-01-08624-00718160» frente a «#01-01-08624-0071816»: la búsqueda anterior daba «trae esta cuenta» y «trae otra» a la vez; la de ahora, solo «otra»');
  const decidirViejo = ({ desdeCliente, cuenta, fecha, ahoraMs, traeLa = B.traeLaCuenta, sinCuenta = false }) => {
    const hoy = desdeCliente.filter(t => ahoraLocal(new Date(Number(t.fecha))).fecha === fecha);
    let i = -1; for (let k = hoy.length - 1; k >= 0; k--) if (traeLa(hoy[k].texto, cuenta)) { i = k; break; }
    if (i < 0) return 'primer';
    if (hoy.slice(i + 1).some(t => B.traeOtraCuenta(t.texto, cuenta))) return 'primer';
    if (sinCuenta && hoy.slice(i + 1).some(t => !(B.idDeTexto(t.texto)[0] === 's' || B.traeLaCuenta(t.texto, cuenta)))) return 'primer';
    return (ahoraMs - Number(hoy[i].fecha)) / 60000 < B.SEGUIMIENTO_DESDE_MIN ? 'primer' : 'seguimiento';
  };
  const t9 = aLas(11, 9), t1030 = aLas(11, 10.5), t1040 = aLas(11, 10 + 40 / 60), t11 = aLas(11, 11), fecha = ahoraLocal(new Date(t11)).fecha;
  const deJuan = { quien: 'gestor', texto: B.renderPlantilla(pid('p25'), { trato: 'señor', nombre: 'Juan Humberto', cuenta: juanC, monto: 1375, franja: 'manana', hora: 9, yo: 'Angel Ubaldo', yoPila: 'Angel' }), fecha: t9 };
  // a) el otro crédito con una cuenta que contiene las cifras de la de Juan.
  const desdeA = [deJuan, { quien: 'gestor', texto: conLaOtra, fecha: t1040 }];
  const viejoA = decidirViejo({ desdeCliente: desdeA, cuenta: juanC, fecha, ahoraMs: t11, traeLa: traeLaVieja, sinCuenta: true });
  const enviosA = [{ cuenta: juanC, de: juanC, ahora: t9 }, { cuenta: judithC, de: judithC, ahora: t1040 }];
  ok(viejoA === 'seguimiento' && !!revisarTelefono(enviosA, { id: 's05', tipo: viejoA, cuenta: juanC, ahora: t11 }) && B.decidirTipo({ desdeCliente: desdeA, cuenta: juanC, fecha, ahoraMs: t11 }).tipo === 'primer',
    'Juan 9:00 → el otro crédito con «01-01-08624-00718160» 10:40 → Juan 11:00 con la traeLaCuenta anterior: seguimiento debajo del otro crédito (la revisión lo caza); la de ahora da primer mensaje');
  // b) el otro crédito por la v431 sin su cuenta.
  const desdeB = [deJuan, { quien: 'gestor', texto: 'Hola, buenas tardes, señorita Judith. Paso hoy por su abono de $709 cuando esté por su zona. Quedo atento.', fecha: t1030 }];
  const viejoB = decidirViejo({ desdeCliente: desdeB, cuenta: juanC, fecha, ahoraMs: t11 });
  const enviosB = [{ cuenta: juanC, de: juanC, ahora: t9 }, { cuenta: '', de: '#01-01-09305-2910652', ahora: t1030 }];
  ok(viejoB === 'seguimiento' && !!revisarTelefono(enviosB, { id: 's24', tipo: viejoB, cuenta: juanC, ahora: t11 }) && B.decidirTipo({ desdeCliente: desdeB, cuenta: juanC, fecha, ahoraMs: t11 }).tipo === 'primer',
    'Juan 9:00 → Judith por la v431 sin su cuenta 10:30 → Juan 11:00 con la decisión anterior: seguimiento debajo del mensaje de Judith (la revisión lo caza); la de ahora da primer mensaje');
  // c) sus propios seguimientos sí caben (la revisión no da rojo de más).
  const seg = { quien: 'gestor', texto: B.renderPlantilla(pid('s02'), { ...dH9 }), fecha: t1030 };
  ok(B.decidirTipo({ desdeCliente: [deJuan, seg], cuenta: juanC, fecha, ahoraMs: t11 }).tipo === 'seguimiento'
    && !revisarTelefono([{ cuenta: juanC, de: juanC, ahora: t9 }, { cuenta: '', de: juanC, ahora: t1030 }], { id: 's05', tipo: 'seguimiento', cuenta: juanC, ahora: t11 }),
    'después de su mensaje, su propio seguimiento del banco: sigue siendo seguimiento (y la revisión no lo marca)');
}
{
  // v432 r5 · Regenerar al final de la vuelta: la selección anterior
  // (sustituta: false) daba el mismo texto.
  const d = { ...dHombreTarde };
  const disp = B.PLANTILLAS.filter(p => p.tipo === 'primer' && !B.noDisponible(p, d)).map(p => p.id);
  const X = disp[disp.length - 1];
  const tX = B.renderPlantilla(pid(X), d);
  const m = { ciclo: [...disp.filter(id => id !== X), '~' + X], idsPalancas: [X], previo: tX, enviados: [], aperturas: [], desdeCliente: [], soltada: X, confirmada: '' };
  const viejo = B.elegirPlantilla({ d, m, tipo: 'primer', semilla: d.cuenta, fecha: '2026-10-05', sustituta: false });
  const nuevo = B.elegirPlantilla({ d, m, tipo: 'primer', semilla: d.cuenta, fecha: '2026-10-05' });
  ok(viejo.texto === tX && !!revisarRegeneracion(tX, viejo.texto) && !revisarRegeneracion(tX, nuevo.texto) && nuevo.diag.sustituta === X && disp.includes(nuevo.plantilla.id) && !nuevo.diag.reinicio,
    `al final de la vuelta (solo le falta ${X}, la que acaba de generar y no mandó), la selección anterior regenera el MISMO texto (la revisión lo caza); la de ahora da ${nuevo.plantilla.id}, una ya recibida, sin reiniciar`);
}
if (ENCENDIDO) {
  // v432 r5 · 50 clientes nuevos el mismo día con la selección anterior (el
  // filtro de arranques de otros clientes también con el grupo forzado): p07
  // se amontona y la revisión de C13 lo caza.
  const viejo = await diaDeNuevos({ dia: 40, semilla: 11, directo: true, minForzado: 1 });
  ok(viejo.max > 6 && (viejo.cuenta.p07 || 0) > 6, `50 clientes nuevos con el filtro de arranques sin mínimo en el grupo forzado: ${viejo.top} (la revisión de C13, tope 6, lo caza)`);
}
if (ENCENDIDO) {
  // La memoria vieja: lo generado contaba como recibido (regenerar gastaba la vuelta).
  const viejaRegen = await serieRegenerando({ cliente: israel, clave: '-Nregen-v', dias: 40, alterar: comoUsada });
  ok(!!revisarSerie(viejaRegen.recibidas, primerosTarde), 'regenerar con la vuelta vieja (lo generado cuenta como usado): lo que recibió repite antes de agotar y la revisión lo caza',
    revisarSerie(viejaRegen.recibidas, primerosTarde) || viejaRegen.recibidas.join(' '));
  // La vuelta reiniciada sin su orden: empieza con una de las últimas que recibió.
  const sinVentana = await serieVentana({ cliente: israel, clave: '-Nven-v', alterar: sinOrden });
  const sinVentanaX = await serieVentana({ cliente: clienteDe('XIUHTEC OCELOTL QUAUH', '#01-09-08806-0013999', '8345550101'), clave: '-Nven-vx', alterar: sinOrden });
  ok(!!revisarVentana(sinVentana.ids, 10) && !!revisarVentana(sinVentanaX.ids, 5),
    'la vuelta reiniciada sin el orden de la anterior: empieza con una de las últimas que recibió y la revisión lo caza', revisarVentana(sinVentana.ids, 10) + ' · ' + revisarVentana(sinVentanaX.ids, 5));
}

// ── E · EL INTERRUPTOR ───────────────────────────────────────────────
console.log('\nE · el interruptor (CONVAU_BANCO=apagado) y lo que está fuera del alcance');
// Con el banco encendido, el camino del modelo copia la vuelta del banco
// ('banco-ya:…') a sus palancas (C3d). Para comparar lo demás byte por byte se
// quita de las palancas, de la memoria escrita y del diagnóstico.
function sinVueltaArrastrada(body) {
  const j = JSON.parse(body);
  const quitar = a => (Array.isArray(a) ? a.filter(x => !(typeof x === 'string' && x.startsWith('banco-ya:'))) : a);
  if (Array.isArray(j.palancas)) j.palancas = quitar(j.palancas);
  for (const [k, v] of Object.entries(j.memoriaEscrita || {})) {
    if (k.startsWith('iaPalancas:') && typeof v === 'string') { try { j.memoriaEscrita[k] = JSON.stringify(JSON.parse(v).map(quitar)); } catch (e) { /* tal cual */ } }
  }
  if (typeof j.diagnostico === 'string') j.diagnostico = j.diagnostico.replace(/,? ?banco-ya:[^,\n]*/g, '');
  return JSON.stringify(j);
}
function matrizEn(raiz, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--matriz', raiz], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').map(l => JSON.parse(l)) };
}
const enc = matrizEn(RAIZ, { CONVAU_BANCO: '' });
const apa = matrizEn(RAIZ, { CONVAU_BANCO: 'apagado' });
if (enc.error || apa.error) mal('no se pudo correr la matriz: ' + (enc.error || apa.error));
else {
  ok(apa.filas.every(f => f.modelo !== 'banco' && !/"banco"/.test(f.body)), `apagado: ningún mensaje sale del banco (${apa.filas.length} casos)`);
  const dentroEnc = enc.filas.filter(f => f.dentro);
  if (!enc.filas.some(f => f.modelo === 'banco')) console.log('  · BANCO_ANGEL está en false en el código: no hay «encendido» que comparar');
  else ok(dentroEnc.length > 20 && dentroEnc.every(f => f.modelo === 'banco'), `encendido: los ${dentroEnc.length} casos del alcance salen del banco`, dentroEnc.filter(f => f.modelo !== 'banco').map(f => f.id).join(' '));
  const distintos = enc.filas.filter((f, i) => !f.dentro && sinVueltaArrastrada(f.body) !== sinVueltaArrastrada(apa.filas[i].body)).map(f => f.id);
  ok(distintos.length === 0, `fuera del alcance, encendido = apagado byte por byte (${enc.filas.filter(f => !f.dentro).length} casos), salvo la palanca «banco-ya:» que el encendido arrastra si la memoria la trae`, distintos.join(' '));
  const arrastran = enc.filas.filter((f, i) => !f.dentro && f.body !== apa.filas[i].body);
  ok(arrastran.length >= 1 && arrastran.every(f => (JSON.parse(f.body).palancas || []).some(x => /^banco-ya:/.test(x))),
    `con la vuelta del banco en la memoria, el camino del modelo la arrastra en sus palancas (${arrastran.map(f => f.id).join(' ')}); su prompt, igual`);
  if (sinHistoria) console.log('  · apagado = v431 byte por byte: necesita la historia de git (se corre sin --sin-historia)');
  else {
    // La versión anterior al banco: el padre del commit que lo agregó (o HEAD si aún no se sube).
    let base = '';
    try {
      const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '--diff-filter=A', '--', 'netlify/lib/banco-angel.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
      base = agrego ? agrego + '^' : 'HEAD';
      const dir = mkdtempSync(join(tmpdir(), 'v431-'));
      execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${base}" netlify www | tar -x -C "${dir}"`]);
      const v431 = matrizEn(dir, {});
      rmSync(dir, { recursive: true, force: true });
      // (v466 · Contra la v431, con su pago y sin la zona también apagado: CONVAU_REQUERIDO.)
      const apaH = matrizEn(RAIZ, { CONVAU_BANCO: 'apagado', CONVAU_REQUERIDO: 'apagado' }), encH = matrizEn(RAIZ, { CONVAU_BANCO: '', CONVAU_REQUERIDO: 'apagado' });
      if (v431.error || apaH.error || encH.error) mal('no se pudo correr la matriz en la v431: ' + (v431.error || apaH.error || encH.error));
      else {
        const dif = apaH.filas.filter((f, i) => f.body !== v431.filas[i].body).map(f => f.id);
        ok(dif.length === 0 && v431.filas.length === apaH.filas.length, `apagado = la v431 (${base}) byte por byte en los ${apaH.filas.length} casos`, dif.join(' '));
        const difFuera = encH.filas.filter((f, i) => !f.dentro && sinVueltaArrastrada(f.body) !== sinVueltaArrastrada(v431.filas[i].body)).map(f => f.id);
        ok(difFuera.length === 0, 'encendido, lo de fuera del alcance = la v431 byte por byte (salvo la palanca «banco-ya:» arrastrada)', difFuera.join(' '));
      }
    } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = v431'); }
  }
}

console.log(`\n════ comprobaciones: ${comprobaciones} · PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
