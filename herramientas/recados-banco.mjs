// ─────────────────────────────────────────────────────────────────────
// recados-banco.mjs — el banco de recados (v457), sin red y sin modelo.
//
// netlify/lib/recados-banco.mjs escribe el recado a una referencia con
// plantillas (PLANTILLAS_RECADO) en lugar del modelo, y armar-prompt (modo
// final y solo_prompt) lo entrega sin llamar a Gemini cuando aplica. Esto
// comprueba, con CUALQUIER conjunto de plantillas que cumpla el formato (no
// conoce sus ids; --plantillas archivo.json prueba otro conjunto antes de
// pegarlo):
//   A · el formato: ids y códigos únicos, modo, largo, adios, huecos conocidos,
//       {tnRef} solo con requiere_nombre_ref, el saludo al principio, {cli}
//       (salvo en el cierre), «Que tenga {adios}.» al final como oración
//       aparte, sin pronombres de género para el cliente, cada modo y largo
//       con dos o más sin nombre de la referencia; la huella que reconoce cada
//       una; una plantilla con {tnRef} sale solo con nombre seguro
//   B · el render de TODAS × referencia (señorita, señor, sin nombre) ×
//       cliente (con trato de mujer y de hombre, sin pila segura) × 9:30,
//       16:00 y 20:00 × tres gestores: huecos, «al/del», concordancia, sin
//       cifras, el nombre de la referencia sin apellidos, las bandas de largo
//       (normal 240–600, corto 160–380, cierre normal 230–600), verificarRecado
//       (con el guardarraíl del recado), la huella dentro de los 220 caracteres, y las primeras
//       cuatro palabras tras el saludo, la cortesía y la presentación
//       distintas dentro de cada modo (arranqueRecado: presentarse igual no
//       es «empezar igual»; su voz abre con «Soy Angel…» en 27 de 30)
//   C · los nombres: los raros de la referencia («Andrea Alvarez Lucas»,
//       MAYÚSCULAS, «Referencia sin nombre», «Herlinda - hermana», «JUANA PEREZ
//       (hermana) 8341234567», «MA. DE JESUS», «DEL ANGEL … MARIA», «la del
//       crédito…», y en el orden del banco «MARIA DEL ANGEL HERNANDEZ», «MARIA
//       LUCAS PEREZ»; con una pila que no abre el nombre, «XOCHITL MARTIN
//       LOPEZ», «ALMA DELIA REYNA LOPEZ», sin nombre: nunca un apellido en el
//       saludo) y los del cliente (el apellido con sus partículas, «el señor
//       Juan de la Cruz»; sin pila segura, en el orden en que se dice: «TORRES
//       REYNA JUAN MANUEL» → «Juan Manuel Torres Reyna», «MA.» → «Maria»; sin
//       anotaciones ni tratos tecleados); «Tomas» en un nombre no tumba las
//       plantillas (el «tú tomas» del guardarraíl); por el handler, el texto nunca lleva
//       los apellidos de la referencia; el respaldo (promptRecado, sin nombre
//       del gestor) saluda «señorita Andrea» y vGestor exige esa fija
//   D · los modos desde la nota (favor, teléfono muerto, quedó de avisarle,
//       cierre, también con las frases que leerNotaRecadoIA no reconoce: «el
//       número de ella ya no entra», «no sabe quién es»; «ella no
//       contestó» no dice «otra vez»; «debe 3 pagos» no aparece; «pidió que
//       no le escriba», «me bloqueó»… frenan, también en el número libre; el
//       teléfono de la referencia o una llamada que sí entró no son teléfono
//       muerto), Extensión, el número libre (sin los tratos tecleados)
//   E · la selección por el HANDLER real (modo final, con la memoria que
//       escribe, como la hoja de Kotlin): 40 referencias de 15 clientes en 30
//       días sin repetir plantilla al mismo teléfono antes de agotar su grupo
//       (y con un grupo de ocho, vueltas completas por la selección pura),
//       dos referencias del mismo cliente el mismo día distintas (contra lo
//       MANDADO hoy, también por la ficha y el número libre, y con 20 recados
//       en medio), regenerar da otra y no gasta, la vuelta nueva sin la última
//       que recibió (aunque la otra la tenga otra referencia del cliente), otra
//       referencia no abre igual que la anterior, el estado que sobrevive a un
//       recado por el modelo, solo_prompt = final; el freno por referencia
//       (después del cierre nada, «ella no contestó» no insiste, un solo
//       seguimiento de «quedó de avisarle»; con su negativa sin el freno);
//       sin_noche de las 19:00 en adelante; un día de Angel (15 recados de favor)
//       sin la misma plantilla más de dos veces
//   F · pruebas negativas plantadas que TIENEN que salir rojo: una plantilla
//       con «crédito», con «!», con hueco suelto, con «no hace falta que me responda», dos que
//       empiezan igual, la selección vieja que repite (y «localizarla», «asunto
//       urgente», «dónde vive», «esa persona», {cli} cortado en «de» o con una
//       anotación, un grupo con una sola sin nombre, el recado de la v456 con
//       «!», «esa persona» y «a el» sin contraer); dos que tras saludo,
//       cortesía y presentación distintos arrancan igual salen rojo, y la
//       selección evita la apertura guardada (como la guarda el servidor y como
//       la guarda el teléfono) pero no por presentarse igual
//   G · el interruptor: con CONVAU_RECADOS=apagado nada sale del banco de
//       recados, el prompt del recado es el de armarGestorIA con la entrada tal
//       cual (la v456) y lo que no es recado sale igual encendido que apagado,
//       byte por byte. Con la historia de git (sin --sin-historia), además:
//       apagado = la versión anterior al banco de recados byte por byte
//
// Uso: node herramientas/recados-banco.mjs [--sin-historia] [--plantillas archivo.json]
//      (sale con 1 si algo falla)
// ─────────────────────────────────────────────────────────────────────
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';

const AQUI = fileURLToPath(import.meta.url);
const RAIZ = join(dirname(AQUI), '..');
const de = (raiz, r) => pathToFileURL(join(raiz, r)).href;
process.env.GEMINI_API_KEY = 'sin-red';
delete process.env.CONVAU_PROMPT_V3;
// v460: con los ejemplos de Angel (IA_CON_EJEMPLOS) el recado lo escribe el
// modelo guiado por estas plantillas y el banco queda de RESPALDO (sale solo
// si la IA falla); el cobro al titular, igual con los 60 de Angel. Esto prueba
// el banco como lo entrega armar-prompt con el interruptor apagado (primero,
// sin modelo: la v459), que es la misma selección que da el respaldo, y
// compara el resto contra la versión anterior al banco de recados. El recado
// del modelo (los ejemplos, su revisión, el respaldo y los frenos con lo que
// escribió el modelo) lo prueba herramientas/ejemplos-angel.mjs (G a J). La
// matriz en otro proceso hereda esto.
process.env.CONVAU_EJEMPLOS = 'apagado';

// ── Lo común: el reloj, el azar, el modelo simulado, el crudo ─────────
async function conReloj(fijo, fn) {
  const R = Date;
  globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [fijo])); } static now() { return fijo; } };
  try { return await fn(); } finally { globalThis.Date = R; }
}
function sembrarAzar(semilla) {
  let a = semilla >>> 0;
  Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function huella(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); }
let llamadasModelo = 0;
function modeloSimulado() {
  globalThis.fetch = async (url, init) => {
    llamadasModelo++;
    const body = JSON.parse(init.body);
    const sys = ((body.systemInstruction && body.systemInstruction.parts) || []).map(p => p.text).join('\n');
    const texto = `Hola, buenos días. Mi nombre es Angel Ubaldo, le escribo de Banco Azteca. Estoy tratando de localizar a una persona (${huella(sys)}), muchas gracias, que tenga buen día!`;
    const j = { candidates: [{ content: { parts: [{ text: texto }] }, finishReason: 'STOP' }], modelVersion: 'simulado' };
    return { ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) };
  };
}
const T0 = Date.parse('2026-10-05T06:00:00Z');   // lunes 5-oct, 0:00 en Monterrey
const aLas = (dia, hora) => T0 + (dia * 24 + hora) * 3600e3;
const HOJA = { etapa: 'visita', objetivo: 'hoy', tono: 'media', solucion: 'auto', extension: 'normal', monto: true, relacion: 'referencia', cifra: 'requerido',
               contexto: '', oferta: '', telContacto: '', lineas: '', montoManual: '', atraso: '', pagoSugerido: '', refTel: '8342051187', refNombre: '', refContexto: '' };
const clienteDe = (nombre, cuenta, tel) => ({ nombre, numCliente: cuenta, diaPago: 'Martes', cuotaSemanal: 450, numeroPagos: 52, pagosRealizados: 20,
                                              tipo: 'convenio', fechaInicio: '2026-01-05', ...(tel ? { telefono: tel } : {}) });
/** El crudo de «Este cliente → Cobrar» con lo que lee la hoja de Kotlin de la memoria. */
function crudoDe({ cliente, clave = '-K1', hoja = {}, gestor = 'Angel Ubaldo', ahora, store = {} }) {
  const h = { ...HOJA, ...hoja };
  const ref10 = String(h.refTel || '').replace(/\D/g, '').slice(-10);
  const claves = [`iaPrevMsg:${clave}:${h.etapa}`, ...(ref10.length === 10 ? [`iaHistorial:tel:${ref10}`] : []), 'iaPalancas:recado', 'iaVar:recado'];
  if (h.relacion !== 'referencia') claves.splice(1, 3, `iaHistorial:${clave}`, `iaPalancas:${clave}`, 'iaVar:ficha');
  return { v: 1, tipo: 'cobranza', cliente, clave, hoja: h, gestor: { nombre: gestor, telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey', ahora },
           memoria: Object.fromEntries(claves.map(k => [k, store[k] ?? null])), compromisos: {}, build: 'recados-banco',
           validar: { refNombre: h.refNombre, refContexto: h.refContexto } };
}
/** El crudo de «Un número libre → Cobrar» con «¿Quién es?» = Referencia. */
function crudoLibreDe({ nombre, tel, detalle = '', extension = 'normal', gestor = 'Angel Ubaldo', ahora, store = {} }) {
  const t10 = String(tel).replace(/\D/g, '').slice(-10);
  return { v: 1, tipo: 'libre', gestor: { nombre: gestor, telControlaMx: '834 123 4567', telGestor: '834 160 0611', zona: 'America/Monterrey', ahora },
           memoria: Object.fromEntries([`iaPrevMsg:dir:${t10}:directo`, `iaHistorial:tel:${t10}`, 'iaPalancas:recado', 'iaVar:recado', `iaContacto:tel:${t10}`].map(k => [k, store[k] ?? null])),
           hoja: { nombre, telefono: tel, detalle, lineas: '', monto: '', dias: '', cuenta: '', oferta: '', escena: 'visita', resultado: 'hoy', presion: 'media',
                   relacion: 'referencia', solucion: 'auto', extension }, build: 'recados-banco' };
}
async function pedir(handler, crudo, extra = { final: true }) {
  const r = await conReloj(crudo.gestor.ahora, () => handler({ httpMethod: 'POST', body: JSON.stringify({ crudo, ...extra }) }));
  return { status: r.statusCode, body: r.body, js: JSON.parse(r.body) };
}
function guardar(store, js) { for (const [k, v] of Object.entries(js.memoriaEscrita || {})) { if (v == null) delete store[k]; else store[k] = String(v); } }

// ── G · la matriz que se corre en un proceso aparte (encendido, apagado, anterior) ──
function casosDeLaMatriz() {
  const casos = [];
  let n = 0;
  const cli = clienteDe('ELIDIA LIZBETH ALVAREZ SIFUENTES', '01-01-09364-1709437', '8341112233');
  const cliH = clienteDe('JUAN HUMBERTO PEREZ LUNA', '01-01-09364-1709438', '8341112234');
  const REFS = ['Andrea Alvarez Lucas', 'Referencia sin nombre', '', 'JUANA PEREZ (hermana) 8341234567'];
  const NOTAS = ['', 'el numero esta apagado', 'quedo de avisarle', 'dice que no la conoce', 'ella no contesto el recado'];
  for (const refNombre of REFS) for (const refContexto of NOTAS) for (const extension of ['normal', 'corto', 'detallado']) for (const h of [9.5, 16, 20]) {
    casos.push({ id: 'r' + (n++), recado: true, cliente: (n % 2 ? cli : cliH), hoja: { refNombre, refContexto, extension }, ahora: aLas(1, h), extra: { final: true } });
  }
  // solo_prompt (el prompt tal cual) y sin nombre del gestor (el respaldo por el modelo).
  for (const refNombre of REFS) for (const extra of [{ solo_prompt: true }, { solo_prompt: true, final: true }]) {
    casos.push({ id: 'r' + (n++), recado: true, cliente: cli, hoja: { refNombre }, ahora: aLas(2, 11), extra });
    casos.push({ id: 'r' + (n++), recado: true, cliente: cli, hoja: { refNombre }, gestor: '', ahora: aLas(2, 11), extra });
  }
  for (const refNombre of REFS) casos.push({ id: 'r' + (n++), recado: true, cliente: cliH, hoja: { refNombre }, gestor: '', ahora: aLas(2, 17), extra: { final: true } });
  // Con memoria: palancas del modelo y del banco de recados, un recado mandado, una apertura.
  const mems = [
    { 'iaPalancas:recado': JSON.stringify([['gestor:localizar', 'gestor-cierre:r3'], ['recado:fav-n1', 'recado-ya:r1x:c1x:fav-n1:lq3k2:']]) },
    { 'iaHistorial:tel:8342051187': JSON.stringify([{ quien: 'gestor', texto: 'Hola, buenos días, Andrea. Mi nombre es Angel Ubaldo, le escribo de Banco Azteca. Estoy tratando de localizar a una persona.', fecha: aLas(1, 10) }]) },
    { 'iaVar:recado': JSON.stringify({ a: ['Soy Angel Ubaldo, de Banco Azteca. Le escribo porque estoy tratando de localizar a NOMBRE y en estos días'], c: [] }) },
  ];
  for (const store of mems) for (const extra of [{ final: true }, { solo_prompt: true }]) for (const gestor of ['Angel Ubaldo', '']) {
    casos.push({ id: 'r' + (n++), recado: true, cliente: cli, hoja: { refNombre: 'Andrea Alvarez Lucas' }, gestor, store, ahora: aLas(3, 12), extra });
  }
  // El número libre como referencia.
  for (const extra of [{ final: true }, { solo_prompt: true }]) for (const gestor of ['Angel Ubaldo', '']) {
    casos.push({ id: 'r' + (n++), recado: true, libre: { nombre: 'Juan Carlos Mendoza Rios', tel: '8347778899' }, gestor, ahora: aLas(3, 15), extra });
  }
  // El freno de la nota que leerNotaRecadoIA no reconoce, y el del número
  // libre (que no tenía): encendido, el aviso; apagado, la v456 (el modelo).
  for (const extra of [{ final: true }, { solo_prompt: true }]) {
    casos.push({ id: 'r' + (n++), recado: true, libre: { nombre: 'Juan Carlos Mendoza Rios', tel: '8347778899', detalle: 'pidio que no le escriba' }, ahora: aLas(3, 16), extra });
    casos.push({ id: 'r' + (n++), recado: true, cliente: cli, hoja: { refNombre: 'Andrea Alvarez Lucas', refContexto: 'dijo que no le volviera a escribir' }, ahora: aLas(3, 16), extra });
    casos.push({ id: 'r' + (n++), recado: true, cliente: cli, hoja: { refNombre: 'MARIA DEL ANGEL HERNANDEZ', refContexto: 'no sabe quien es' }, ahora: aLas(3, 16), extra });
  }
  // Lo que no es recado: el deudor por la ficha y por el número libre, con y sin el banco de Angel.
  const DEUDOR = [{}, { tono: 'alta' }, { extension: 'corto' }, { contexto: 'no contesto ayer' }, { etapa: 'seguimiento' }, { etapa: 'dialogo' }, { montoManual: '1533' }, { montoManual: '1533', tono: 'suave' }];
  for (const hoja of DEUDOR) for (const h of [10, 17]) for (const extra of [{ final: true }, { solo_prompt: true }]) {
    casos.push({ id: 'd' + (n++), recado: false, cliente: cliH, clave: '-Kd', hoja: { relacion: 'deudor', refTel: '', ...hoja }, ahora: aLas(4, h), extra });
  }
  casos.push({ id: 'd' + (n++), recado: false, libreDeudor: true, ahora: aLas(4, 12), extra: { final: true } });
  return casos;
}
async function correrMatriz(raiz) {
  modeloSimulado();
  const { handler } = await import(de(raiz, 'netlify/functions/armar-prompt.mjs'));
  const { armarGestorIA } = await import(de(raiz, 'netlify/lib/prompt-gestor.mjs'));
  const { desdeCrudoIA } = await import(de(raiz, 'www/ia-entrada.js'));
  for (const k of casosDeLaMatriz()) {
    const store = { ...(k.store || {}) };
    let crudo;
    if (k.libre) crudo = crudoLibreDe({ ...k.libre, gestor: k.gestor ?? 'Angel Ubaldo', ahora: k.ahora, store });
    else if (k.libreDeudor) crudo = { ...crudoLibreDe({ nombre: 'Juan Carlos Mendoza Rios', tel: '8347778899', ahora: k.ahora, store }), hoja: { ...crudoLibreDe({ nombre: 'Juan Carlos Mendoza Rios', tel: '8347778899', ahora: k.ahora }).hoja, relacion: 'deudor', monto: '600' } };
    else crudo = crudoDe({ cliente: k.cliente, clave: k.clave || '-K1', hoja: k.hoja, gestor: k.gestor ?? 'Angel Ubaldo', ahora: k.ahora, store });
    sembrarAzar(Number.parseInt(huella(k.id), 36));
    const r = await pedir(handler, crudo, k.extra);
    // El prompt que arma armarGestorIA con la entrada TAL CUAL (la v456), para
    // compararlo con lo que sale apagado.
    let v456 = '';
    if (k.recado && k.extra.solo_prompt) {
      try { v456 = await conReloj(k.ahora, () => JSON.stringify(armarGestorIA(desdeCrudoIA(crudo).entrada))); } catch (e) { v456 = 'error: ' + e.message; }
    }
    process.stdout.write(JSON.stringify({ id: k.id, recado: k.recado, status: r.status, modelo: r.js.modelo || '', body: r.body, v456 }) + '\n');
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
const iPl = process.argv.indexOf('--plantillas');
const archivoPlantillas = iPl > 0 ? process.argv[iPl + 1] : '';
const R = await import(de(RAIZ, 'netlify/lib/recados-banco.mjs'));
const { casoGestorIA, armarGestorIA, ahoraLocal } = await import(de(RAIZ, 'netlify/lib/prompt-gestor.mjs'));
const { franjaDeHora } = await import(de(RAIZ, 'netlify/lib/banco-angel.mjs'));
const { agregarTurnoIA } = await import(de(RAIZ, 'www/ia-salida.js'));
const { desdeCrudoIA, variedadConTextoIA } = await import(de(RAIZ, 'www/ia-entrada.js'));
const G = await import(de(RAIZ, 'www/ia-guardrail.js'));
modeloSimulado();
const { handler } = await import(de(RAIZ, 'netlify/functions/armar-prompt.mjs'));

let problemas = 0, comprobaciones = 0;
const bien = m => { comprobaciones++; console.log('  ✓ ' + m); };
const mal = m => { comprobaciones++; problemas++; console.log('  ✗ ' + m); };
const ok = (cond, m, detalle) => cond ? bien(m) : mal(m + (detalle ? ' · ' + detalle : ''));

const LISTA = archivoPlantillas ? JSON.parse(readFileSync(resolve(archivoPlantillas), 'utf8')) : R.PLANTILLAS_RECADO;
const DEL_MODULO = LISTA === R.PLANTILLAS_RECADO;
// Las que pasan la revisión con unos datos de siempre: lo que el servidor de
// verdad entregaría. Con las del módulo son todas; con un conjunto ajeno que
// traiga alguna mala (A y B ya la dicen), las pruebas de la selección no se
// confunden con ella.
const D_STD = { franja: 'manana', tnRef: 'señorita Andrea', cli: 'la señorita Karla Alvarez', yo: 'Angel Ubaldo', yoPila: 'Angel' };
const pasaRevision = (p, d = D_STD) => { try { return !R.verificarRecado(R.renderRecado(p, d), d).length; } catch (e) { return false; } };
const LISTA_OK = Array.isArray(LISTA) ? LISTA.filter(p => pasaRevision(p)) : [];
// Lo que pasa por el handler sale de las plantillas del módulo (las que entrega el servidor).
const SERV = R.PLANTILLAS_RECADO;
if (!DEL_MODULO) console.log(`· Plantillas de ${archivoPlantillas} (${Array.isArray(LISTA) ? LISTA.length : '?'}): A, B, F y la selección pura corren con ellas; C, D, E y G usan las del módulo (las que el servidor entrega).`);
const ENCENDIDO = R.RECADOS_BANCO;
if (!ENCENDIDO) console.log('· RECADOS_BANCO está apagado en este proceso: se prueban las plantillas, la revisión y el interruptor; lo que pasa por el handler (C, D, E) se omite.');

// ── Los datos de la matriz B (por el camino real: nombreRefParaSaludo y casoGestorIA) ──
const REFS_B = [
  { k: 'señorita', crudo: 'Andrea Alvarez Lucas', tn: 'señorita Andrea', apellidos: ['Lucas'] },
  { k: 'señor', crudo: 'JUAN CARLOS RAMIREZ LOPEZ', tn: 'señor Juan Carlos', apellidos: ['Ramirez', 'RAMIREZ', 'Lopez', 'LOPEZ'] },
  { k: 'sin nombre', crudo: 'Referencia sin nombre', tn: '', apellidos: ['Referencia'] },
];
const cliDe = nombre => R.clienteAnteTercero(casoGestorIA({ cliente: { nombre, numCliente: '01-01-09364-1709437' }, opciones: { relacion: 'referencia', etapa: 'visita' } }));
const CLIS_B = [
  { k: 'con trato (ella)', nombre: 'KARLA ALVAREZ RUIZ', cli: 'la señorita Karla Alvarez' },
  { k: 'con trato (él)', nombre: 'JUAN HUMBERTO PEREZ LUNA', cli: 'el señor Juan Humberto Perez' },
  { k: 'sin pila segura', nombre: 'ELIDIA LIZBETH ALVAREZ SIFUENTES', cli: 'Elidia Lizbeth Alvarez Sifuentes' },
];
const HORAS_B = [9.5, 16, 20];
const GESTORES_B = [['Angel Ubaldo', 'Angel'], ['García', 'García'], ['Maria Fernanda Castillo', 'Maria Fernanda']];
// El cierre normal no nombra al cliente ni pide nada: su banda empieza antes
// (R2 pedía cierres de unos 290; rellenarlo para llegar a 330 sonaba a IA).
// v457 r6: sin la salida (Angel no la quiere) los normales bajan a ~250.
const BANDAS = { normal: [240, 600], corto: [160, 380], 'cierre/normal': [230, 600] };
const bandaDe = p => BANDAS[p.modo + '/' + p.largo] || BANDAS[p.largo] || [0, Infinity];
const usaNombreRef = p => /\{(aRef|tnRef)\}/.test(String(p.texto || ''));

/** B como función: [] si todo bien (las negativas la corren sobre conjuntos malos). */
function revisarRender(lista) {
  const fallas = [];
  let n = 0, saltadas = 0;
  const arranques = new Map();   // contexto|modo → Map(arranque → id)
  const H = R.huellasRecado(lista);
  for (const ref of REFS_B) for (const c of CLIS_B) for (const hora of HORAS_B) for (const [yo, yoPila] of GESTORES_B) {
    const d = { franja: franjaDeHora(Math.floor(hora)), tnRef: ref.tn, cli: c.cli, yo, yoPila };
    const ctx = `${ref.k}/${c.k}/${hora}/${yo}`;
    for (const p of lista) {
      if (p.requiere_nombre_ref && !d.tnRef) { saltadas++; continue; }
      let t;
      try { t = R.renderRecado(p, d); } catch (e) { fallas.push(`${p.id} · ${ctx}: ${e.message}`); continue; }
      n++;
      const m = R.verificarRecado(t, d);
      if (m.length) fallas.push(`${p.id} · ${ctx}: ${m.join(' · ')}`);
      const [a, b] = bandaDe(p);
      if (t.length < a || t.length > b) fallas.push(`${p.id} · ${ctx}: ${t.length} caracteres (${p.largo}: ${a}–${b})`);
      if (R.idDeRecado(t, lista) !== p.id) fallas.push(`${p.id} · ${ctx}: la huella reconoce «${R.idDeRecado(t, lista)}»`);
      else if (t.indexOf(H[p.id]) + H[p.id].length > 220) fallas.push(`${p.id} · ${ctx}: la huella termina después del carácter 220 (los enviados viajan recortados)`);
      // El nombre de la referencia: con trato y pila si es seguro, nunca sus apellidos.
      if (d.tnRef && usaNombreRef(p) && !t.includes(d.tnRef)) fallas.push(`${p.id} · ${ctx}: sin «${d.tnRef}»`);
      for (const ap of ref.apellidos) if (new RegExp('(?<![\\p{L}])' + ap + '(?![\\p{L}])', 'u').test(t)) fallas.push(`${p.id} · ${ctx}: dice «${ap}» de la referencia`);
      // El cliente, una vez como sea (contraído «al señor…», «del señor…»).
      const sinArt = c.cli.replace(/^(?:el|la)\s+/, '');
      const conCli = String(p.texto || '').includes('{cli}');   // (el cierre puede no nombrarlo)
      if (conCli && !t.includes(sinArt)) fallas.push(`${p.id} · ${ctx}: no nombra a «${c.cli}»`);
      if (conCli && /^el\s/.test(c.cli) && !new RegExp('(?:\\bal|\\bdel|\\bel) ' + sinArt).test(t)) fallas.push(`${p.id} · ${ctx}: «${c.cli}» sin su artículo`);
      // Lo que distingue cómo arranca: las primeras cuatro palabras tras el
      // saludo, la cortesía y la presentación (arranqueRecado).
      const kk = ctx + '|' + p.modo;
      if (!arranques.has(kk)) arranques.set(kk, new Map());
      const arr = R.arranqueRecado(t, [yo, yoPila]);
      const otro = arranques.get(kk).get(arr);
      if (otro) fallas.push(`${p.id} y ${otro} · ${ctx}: empiezan igual después del saludo («${arr}»)`);
      else arranques.get(kk).set(arr, p.id);
    }
  }
  return { fallas, n, saltadas };
}

/** Las repeticiones al mismo teléfono antes de agotar su grupo ([] si ninguna). */
function repeticionesAntesDeAgotar(envios, lista) {
  const mal = [];
  const vueltas = new Map();   // tel|grupo → { ya: Set, ultima }
  for (const e of envios) {
    const grupo = lista.filter(p => p.modo === e.modo && p.largo === e.largo && (!p.requiere_nombre_ref || e.conNombre)).map(p => p.id);
    const k = e.tel + '|' + e.modo + '|' + e.largo + '|' + e.conNombre;
    const v = vueltas.get(k) || { ya: new Set(), ultima: '' };
    if (v.ya.size >= grupo.length) {
      // Vuelta nueva: no empieza con la última que recibió (si hay otra).
      if (grupo.length > 1 && e.id === v.ultima) mal.push(`${e.tel} (${e.modo}/${e.largo}): la vuelta nueva empieza con la última que recibió, ${e.id}`);
      v.ya = new Set();
    } else if (v.ya.has(e.id)) mal.push(`${e.tel} (${e.modo}/${e.largo}): ${e.id} otra vez sin agotar su grupo (recibió ${[...v.ya].join(', ')} de ${grupo.length})`);
    v.ya.add(e.id); v.ultima = e.id;
    vueltas.set(k, v);
  }
  return mal;
}

/**
 * Una serie de recados al MISMO teléfono por la selección pura (armarRecadoBanco
 * con la memoria que dejaría la hoja: el turno en su historial y las palancas
 * en la bolsa 'recado'), un día cada uno. Para conjuntos que no son los del
 * módulo y para la prueba negativa.
 */
async function serieDirecta({ lista, n, ignorarHistoria = false, refNombre = 'Andrea', extension = 'normal', tel = '8349990051' }) {
  const s = {}, cl = clienteDe('KARLA ALVAREZ RUIZ', '01-01-09364-1709495', '8341119995'), env = [];
  for (let i = 0; i < n; i++) {
    const ahora = aLas(46 + i, 10);
    const crudo = crudoDe({ cliente: cl, clave: '-F', hoja: { refTel: tel, refNombre, extension }, ahora, store: s });
    const ent = desdeCrudoIA(crudo).entrada;
    const x = await conReloj(ahora, () => R.armarRecadoBanco(ent, { crudo, ignorarHistoria, lista }));
    if (!x) break;
    mandar(s, tel, x.texto, ahora + 60e3);
    const pals = JSON.parse(s['iaPalancas:recado'] || '[]'); s['iaPalancas:recado'] = JSON.stringify([...pals, x.palancas].slice(-2));
    env.push({ tel, modo: x.modo, largo: x.largo, conNombre: !!refNombre && x.diag.nombreRef === 'sí', id: x.id });
  }
  return env;
}

// ── A · EL FORMATO ────────────────────────────────────────────────────
console.log('\nA · el formato de las plantillas');
{
  const f = R.revisarPlantillasRecado(LISTA);
  ok(f.length === 0, `${LISTA.length} plantillas con el formato (id, modo, largo, adios, requiere_nombre_ref, huecos, saludo al principio, {cli}, «Que tenga {adios}.» al final, sin pronombres de género)`, f.slice(0, 6).join(' | '));
  const cuenta = R.MODOS_RECADO.map(m => `${m}: ${R.LARGOS_RECADO.map(l => LISTA.filter(p => p.modo === m && p.largo === l).length).join('+')}`).join(' · ');
  ok(R.MODOS_RECADO.every(m => R.LARGOS_RECADO.some(l => LISTA.some(p => p.modo === m && p.largo === l))), 'cada modo tiene plantillas (normal+corto) · ' + cuenta);
  const H = R.huellasRecado(LISTA);
  ok(LISTA.every(p => H[p.id]), 'cada plantilla tiene huella (un pedazo suyo que no está en ninguna otra)', LISTA.filter(p => !H[p.id]).map(p => p.id).join(' '));
  const sinNombre = R.MODOS_RECADO.flatMap(m => R.LARGOS_RECADO.map(l => LISTA.filter(p => p.modo === m && p.largo === l && !p.requiere_nombre_ref).length));
  ok(sinNombre.every(n => n >= 2), 'cada modo y largo tiene al menos dos sin nombre de la referencia (sin nombre seguro: el número libre, «Referencia sin nombre»)', sinNombre.join(' '));
  // requiere_nombre_ref (con o sin plantillas que lo usen en el conjunto): una
  // plantilla con {tnRef} no sale sin nombre seguro y sí con él.
  const conARef = LISTA_OK.find(p => p.modo === 'favor' && /\{aRef\}/.test(p.texto)) || LISTA_OK.find(p => /\{aRef\}/.test(p.texto));
  if (conARef) {
    const sint = { ...conARef, id: 'sintetica-con-nombre', requiere_nombre_ref: true, texto: conARef.texto.replace('{aRef}', ', {tnRef}') + '' };
    const dd = { franja: 'tarde', cli: 'la señorita Karla Alvarez', yo: 'Angel Ubaldo', yoPila: 'Angel' };
    const sinN = R.grupoDeRecado({ modo: sint.modo, largo: sint.largo, d: { ...dd, tnRef: '' }, lista: [...LISTA, sint] });
    const conN = R.grupoDeRecado({ modo: sint.modo, largo: sint.largo, d: { ...dd, tnRef: 'señorita Andrea' }, lista: [...LISTA, sint] });
    const tx = (conN.candidatas.find(x => x.p.id === sint.id) || {}).texto || '';
    ok(!sinN.candidatas.some(x => x.p.id === sint.id) && tx.includes('señorita Andrea') && !R.revisarPlantillasRecado([...LISTA, sint]).some(x => x.includes(sint.id)),
       'una plantilla con {tnRef} y requiere_nombre_ref: sin nombre seguro no sale; con él sale con «señorita Andrea»', tx.slice(0, 80));
  }
}

// ── B · EL RENDER ─────────────────────────────────────────────────────
console.log('\nB · render: todas × referencia (señorita, señor, sin nombre) × cliente (trato ella, trato él, sin pila) × 9:30/16:00/20:00 × 3 gestores');
{
  const tnOk = REFS_B.every(r => R.nombreRefParaSaludo(r.crudo).tnRef === r.tn) && CLIS_B.every(c => cliDe(c.nombre).cli === c.cli);
  ok(tnOk, 'los datos de la matriz salen del camino real: «señorita Andrea», «señor Juan Carlos», sin nombre; «la señorita Karla Alvarez», «el señor Juan Humberto Perez», «Elidia Lizbeth Alvarez Sifuentes»',
     REFS_B.map(r => R.nombreRefParaSaludo(r.crudo).tnRef).concat(CLIS_B.map(c => cliDe(c.nombre).cli)).join(' | '));
  // El arranque salta el saludo, la cortesía suelta y la oración de
  // presentación (sus cinco formas), en el texto entero y en la apertura que
  // guarda la memoria (sin «Buenos días.» ni «¿Cómo está?», recortada a 110).
  const YO_A = ['Angel Ubaldo', 'Angel'];
  const ARR = [
    ['Buenos días, señorita Andrea. ¿Cómo está? Soy Angel Ubaldo, de Banco Azteca. Quise localizar a la señorita Karla Alvarez.', 'quise localizar a la'],
    ['Buenos días. Soy Angel, de Banco Azteca. ¿Cómo va su día? Quise localizar a la señorita Karla Alvarez.', 'quise localizar a la'],
    ['Hola, ¿qué tal? Buenas tardes. Le escribe Angel Ubaldo, de Banco Azteca. ¿Tiene oportunidad de comentarle algo?', 'tiene oportunidad de comentarle'],
    ['Buenas tardes, señorita Andrea. Hola, ¿cómo está? Mi nombre es Angel Ubaldo, soy de Banco Azteca. Si le escribo a usted es porque sí.', 'si le escribo a'],
    ['Hola, señorita Andrea, buenos días. Quizá no reconozca este número; soy Angel Ubaldo, de Banco Azteca. Quería comunicarme con usted.', 'queria comunicarme con usted'],
    ['Hola, buenas noches. ¿Qué tal? Por si no tiene guardado este número, soy Angel, de Banco Azteca. Usted amablemente se ofreció.', 'usted amablemente se ofrecio'],
    ['Hola, ¿cómo está? Quería ponerme en contacto con NOMBRE, pero no he podido', 'queria ponerme en contacto'],
    ['Soy Angel Ubaldo, de Banco Azteca. Le escribo porque estoy tratando de localizar a NOMBRE y en estos días', 'le escribo porque estoy'],
    ['Hola, señorita NOMBRE, buenos días. Quizá no reconozca este número; soy Angel Ubaldo, de Banco Azte', ''],
    // Lo que no es presentación ni cortesía sí cuenta («Le escribo porque…», el porqué antes de presentarse).
    ['Buenos días. Le escribo porque no he podido comunicarme. Soy Angel Ubaldo, de Banco Azteca.', 'le escribo porque no'],
  ];
  const malArr = ARR.map(([t, esp]) => [R.arranqueRecado(t, YO_A), esp, t]).filter(([a, esp]) => a !== esp);
  ok(!malArr.length, `arranqueRecado salta el saludo, la cortesía («¿Cómo está?», «¿qué tal?», «¿Cómo va su día?», «Hola, ¿cómo está?») y la presentación («Soy / Le escribe / Mi nombre es … de Banco Azteca.», «Quizá no reconozca este número; soy…», «Por si no tiene guardado este número, soy…»; también cortada al final de la apertura guardada) (${ARR.length} casos)`,
     malArr.map(([a, esp, t]) => `«${t.slice(0, 50)}…» da «${a}» y no «${esp}»`).join(' | '));
  const r = revisarRender(LISTA);
  ok(r.n > 300 && r.fallas.length === 0, `${r.n} textos armados (${r.saltadas} sin nombre de la referencia que no aplican): verificarRecado y el guardarraíl, «al/del», concordancia, sin cifras, sin apellidos de la referencia, bandas de largo (normal 240–600, corto 160–380, cierre normal 230–600), huella en los primeros 220, primeras cuatro palabras tras el saludo, la cortesía y la presentación distintas en cada modo`, r.fallas.slice(0, 5).join(' | '));
  // Muestras para leer (una por modo y largo, de mañana, a la señorita, cliente sin pila).
  const d = { franja: 'manana', tnRef: 'señorita Andrea', cli: 'Elidia Lizbeth Alvarez Sifuentes', yo: 'Angel Ubaldo', yoPila: 'Angel' };
  for (const m of R.MODOS_RECADO) for (const l of R.LARGOS_RECADO) {
    const p = LISTA.find(x => x.modo === m && x.largo === l);
    if (p) console.log(`    · ${p.id} (${m}, ${l}): «${R.renderRecado(p, d)}»`);
  }
}

// ── C · LOS NOMBRES ───────────────────────────────────────────────────
console.log('\nC · los nombres de la referencia y del cliente');
const NOMBRES_REF = [
  ['Andrea Alvarez Lucas', 'señorita Andrea'], ['ANDREA ALVAREZ LUCAS', 'señorita Andrea'], ['Referencia sin nombre', ''],
  ['Herlinda - hermana', ''], ['JUANA PEREZ (hermana) 8341234567', 'señorita Juana'], ['MA. DE JESUS LOPEZ', ''], ['MA.DE JESUS LOPEZ', ''],
  ['DEL ANGEL HERNANDEZ MARIA', ''], ['la del crédito de Jorge', ''], ['Guadalupe Torres Luna', 'Guadalupe'], ['MARIA DE LOURDES SANCHEZ', 'señorita Maria'],
  ['GARCIA', ''], ['Rosa', 'señorita Rosa'], ['Juan Carlos Ramirez', 'señor Juan'], ['JUAN CARLOS RAMIREZ LOPEZ', 'señor Juan Carlos'], ['', ''],
  // En el orden del archivo del banco (nombre, paterno, materno), las dos
  // últimas unidades son apellidos aunque sean nombres o lleven partícula.
  ['MARIA DEL ANGEL HERNANDEZ', 'señorita Maria'], ['JOSE DEL ANGEL MARTINEZ', 'señor Jose'], ['JUAN DEL ANGEL CRUZ', 'señor Juan'],
  ['MARIA LUCAS PEREZ', 'señorita Maria'], ['MARIA SALVADOR PEREZ', 'señorita Maria'], ['MARIA MARTIN GARCIA', 'señorita Maria'],
  ['MARIA TOMAS PEREZ', 'señorita Maria'], ['JUAN LUCAS HERNANDEZ', 'señor Juan'], ['MARIA LUCAS PEREZ GARCIA', 'señorita Maria'],
  ['Maria Jose Lopez Perez', 'señorita Maria Jose'], ['Juan y Maria Perez', 'señor Juan'], ['ANGEL MARTHA LOPEZ', ''],
  // La pila que no abre el nombre es un apellido (en el orden del archivo del
  // banco): sin nombre, nunca «señor Martin» ni «señorita Reyna». Un trato
  // tecleado al principio no cuenta; tecleado al revés, sin nombre (lo seguro).
  ['XOCHITL MARTIN LOPEZ', ''], ['ALMA DELIA REYNA LOPEZ', ''], ['YAJAIRA TOMAS HERNANDEZ', ''], ['LIZBETH ALEJANDRO GOMEZ', ''], ['ZULEMA MARTIN DEL CAMPO', ''],
  ['Sra. Andrea', 'señorita Andrea'], ['Doña Andrea', 'señorita Andrea'], ['Perez Andrea', ''],
];
{
  const malN = NOMBRES_REF.filter(([n, e]) => R.nombreRefParaSaludo(n).tnRef !== e).map(([n, e]) => `«${n}» → «${R.nombreRefParaSaludo(n).tnRef}» (esperado «${e}»)`);
  ok(!malN.length, `${NOMBRES_REF.length} nombres de la referencia: trato y pila si es seguro, si no sin nombre; nunca apellidos, parentesco, cifras ni «Referencia sin nombre»`, malN.join(' · '));
  const CLIS = [['ELIDIA LIZBETH ALVAREZ SIFUENTES', 'Elidia Lizbeth Alvarez Sifuentes'], ['ALVAREZ SIFUENTES ELIDIA LIZBETH', 'Elidia Lizbeth Alvarez Sifuentes'], ['TORRES REYNA JUAN MANUEL', 'Juan Manuel Torres Reyna'], ['ALVAREZ JUAN CARLOS', 'el señor Juan Carlos Alvarez'], ['TORRES REYNA ELIDIA', 'Torres Reyna Elidia'], ['ALVAREZ SIFUENTES ELIDIA', 'Elidia Alvarez Sifuentes'], ['MA. DEL CARMEN RODRIGUEZ SALAZAR', 'la señorita Maria del Carmen Rodriguez'],
    ['KARLA ALVAREZ RUIZ', 'la señorita Karla Alvarez'], ['JUAN HUMBERTO PEREZ LUNA', 'el señor Juan Humberto Perez'], ['MA. DE JESUS LOPEZ', 'la señorita Maria de Jesus Lopez'],
    ['DEL ANGEL HERNANDEZ MARIA', 'Del Angel Hernandez Maria'], ['GUADALUPE TORRES LUNA', 'Guadalupe Torres'],
    // El primer apellido con sus partículas (aQuien escribía «el señor Juan de»).
    ['JUAN DE LA CRUZ PEREZ', 'el señor Juan de la Cruz'], ['DE LA GARZA PEREZ JUAN', 'el señor Juan de la Garza'], ['MARIA DE LA LUZ HERNANDEZ', 'la señorita Maria de la Luz'],
    ['ROSA MARIA DE LA GARZA', 'la señorita Rosa de la Garza'], ['LUIS DE LEON SOTO', 'el señor Luis de Leon'], ['ANA DE LOS SANTOS RUIZ', 'la señorita Ana de los Santos'],
    ['JUAN DE DIOS PEREZ LUNA', 'el señor Juan de Dios'],
    // Anotaciones y tratos tecleados (Firebase, «A quién buscas» del número libre).
    ['ALVAREZ SIFUENTES ELIDIA - TRABAJA EN SORIANA', 'Elidia Alvarez Sifuentes'], ['ELIDIA ALVAREZ (VIVE CON SU MAMA)', 'Elidia Alvarez'],
    ['Sr. Juan Perez', 'el señor Juan Perez'], ['Lic. Mario Ruiz', 'el señor Mario Ruiz'], ['la señora Juana', 'la señorita Juana'],
    ['Karla (la hija)', 'la señorita Karla'], ['Juan y Maria Perez', 'el señor Juan Perez'], ['MARIA DE (hermana)', 'la señorita Maria']];
  const malC = CLIS.filter(([n, e]) => cliDe(n).cli !== e).map(([n, e]) => `«${n}» → «${cliDe(n).cli}» (esperado «${e}»)`);
  ok(!malC.length, `${CLIS.length} nombres del cliente: trato, pila y primer apellido (con sus partículas) con pila segura; si no (o si la pila puede ser apellido), el nombre completo sin artículo ni trato; sin anotaciones ni tratos tecleados`, malC.join(' · '));
  // Cada {cli} pasa la revisión dentro de una plantilla (sin partícula al final ni anotación).
  const pl = LISTA_OK.find(p => p.modo === 'favor' && p.largo === 'normal' && !p.requiere_nombre_ref) || LISTA[0];
  const malV = CLIS.map(([n]) => { const cli = cliDe(n).cli; const d = { franja: 'tarde', tnRef: '', cli, yo: 'Angel Ubaldo', yoPila: 'Angel' }; return [n, R.verificarRecado(R.renderRecado(pl, d), d)]; }).filter(([, m]) => m.length).map(([n, m]) => `«${n}»: ${m.join(' · ')}`);
  ok(!malV.length, `los ${CLIS.length} nombres del cliente, dentro de una plantilla, pasan verificarRecado`, malV.join(' | '));
  // «Tomas» en un nombre: el guardarraíl lee «tú tomas» como tuteo y tumbaba
  // TODAS (el recado lo escribía el modelo). verificarRecado le pasa el texto
  // con los nombres de los datos cambiados: todas pasan. Negativa: el texto tal
  // cual, el guardarraíl lo tumba.
  const DT = [{ tnRef: 'señor Tomas', cli: 'la señorita Karla Alvarez' }, { tnRef: '', cli: 'el señor Tomas Garcia' }, { tnRef: '', cli: 'Karla Tomas Lopez' }];
  const malT = [];
  let tumbaba = 0;
  for (const x of DT) for (const p of LISTA_OK) {
    const d = { franja: 'tarde', yo: 'Angel Ubaldo', yoPila: 'Angel', ...x };
    if (p.requiere_nombre_ref && !d.tnRef) continue;
    const t = R.renderRecado(p, d);
    const m = R.verificarRecado(t, d);
    if (m.length) malT.push(`${p.id} con «${x.tnRef || x.cli}»: ${m.join(' · ')}`);
    if (!G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'referencia', permitirCifras: false, cifrasEsperadas: [] }).ok) tumbaba++;
  }
  ok(!malT.length && tumbaba > 0, `«Tomas» en la referencia, en el cliente y en un apellido: todas pasan verificarRecado (el guardarraíl tal cual tumbaba ${tumbaba})`, malT.slice(0, 3).join(' | '));
}
if (ENCENDIDO) {
  const cli = clienteDe('ELIDIA LIZBETH ALVAREZ SIFUENTES', '01-01-09364-1709437', '8341112233');
  // Las palabras del cliente y del gestor sí van en el texto («Alvarez» es de
  // los dos; «Angel», del gestor): no cuentan como de la referencia.
  // (Con un gestor sin «Angel»: el «del Angel» de la referencia no se esconde detrás del suyo.)
  const GESTOR_C = 'Ramon Treviño';
  const propias = new Set(['ELIDIA LIZBETH ALVAREZ SIFUENTES', GESTOR_C].join(' ').toLowerCase().split(/\s+/));
  const malH = [];
  for (const [n, e] of NOMBRES_REF) {
    if (/crédito/.test(n)) continue;   // la precondición lo para antes (abajo)
    const r = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: n }, gestor: GESTOR_C, ahora: aLas(1, 9.5) }), { solo_prompt: true });
    const t = String(r.js.userPrompt || '');
    const p = SERV.find(x => x.id === (r.js.recado || {}).id) || {};
    // («sin» y «nombre» de «Referencia sin nombre» son palabras de las plantillas: «Mi nombre es».)
    const restos = n.replace(/\(.*$/, '').split(/[\s.\-]+/).filter(w => w.length > 2 && !e.toLowerCase().includes(w.toLowerCase()) && !propias.has(w.toLowerCase()) && !(/sin nombre/i.test(n) && /^(?:sin|nombre|referencia)$/i.test(w)));
    if (r.js.modelo !== 'banco-recado') malH.push(`«${n}»: no salió del banco (${JSON.stringify(r.js.recado || r.js.aviso || '')})`);
    else if (e && usaNombreRef(p) && !t.includes(e)) malH.push(`«${n}»: sin «${e}»`);
    else if (restos.some(w => new RegExp('(?<![\\p{L}])' + w + '(?![\\p{L}])', 'iu').test(t))) malH.push(`«${n}»: el texto lleva «${restos.find(w => new RegExp('(?<![\\p{L}])' + w + '(?![\\p{L}])', 'iu').test(t))}»`);
    else if (/\d|hermana|Referencia sin nombre/i.test(t)) malH.push(`«${n}»: cifra, parentesco o «Referencia sin nombre» en el texto`);
  }
  ok(!malH.length, `por el handler: los ${NOMBRES_REF.length - 1} nombres raros salen del banco con «señorita Andrea» (o sin nombre) y sin apellidos, parentesco ni cifras de la referencia`, malH.join(' · '));
  const rc = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'la del crédito de Jorge' }, ahora: aLas(1, 9.5) }), { final: true });
  ok(!!rc.js.aviso && !rc.js.final, 'un nombre que delata el asunto («la del crédito de Jorge») lo sigue parando la precondición, antes del banco', rc.body.slice(0, 120));
  // El respaldo: sin nombre del gestor el banco no aplica y escribe el modelo (promptRecado).
  const rr = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'Andrea Alvarez Lucas' }, gestor: '', ahora: aLas(1, 9.5) }), { solo_prompt: true });
  const g = rr.js.gestor || {};
  ok(rr.js.modelo !== 'banco-recado' && g.forma === 'recado' && (g.fijas || [])[0] === 'Hola, buenos días, señorita Andrea.' && !/Alvarez Lucas/.test(rr.js.systemPrompt || '') && /sin nombre del gestor/.test(JSON.stringify(rr.js.recado || '')),
     'el respaldo (sin nombre del gestor: el modelo con promptRecado) saluda «Hola, buenos días, señorita Andrea.» sin sus apellidos, y dice por qué no salió del banco', JSON.stringify(g.fijas) + ' ' + JSON.stringify(rr.js.recado));
  const ej = ((rr.js.systemPrompt || '').match(/cambia solo lo que haga falta:\n- (.*)/) || [])[1] || '';
  const obediente = `${g.fijas[0]} ${g.fijas[1]} ${ej}, ${g.cierre}`;
  const revisar = t => G.validarSalidaIA(t, { contexto: 'mensajes', relacion: 'referencia', permitirCifras: false, cifrasEsperadas: [], gestor: g });
  const vOk = revisar(obediente), vCrudo = revisar(obediente.replace('señorita Andrea', 'Andrea Alvarez Lucas'));
  ok(vOk.ok && !vCrudo.ok && /tal cual/.test(vCrudo.resumen), 'vGestor exige la fija que se le manda: el texto con «señorita Andrea» pasa; con «Andrea Alvarez Lucas» no', vOk.resumen + ' / ' + vCrudo.resumen);
  // Sin nombre de la referencia: la fija sin nombre.
  const rs = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'Referencia sin nombre' }, gestor: '', ahora: aLas(1, 16) }), { solo_prompt: true });
  ok(((rs.js.gestor || {}).fijas || [])[0] === 'Hola, buenas tardes.', 'el respaldo con «Referencia sin nombre» saluda sin nombre («Hola, buenas tardes.»)', JSON.stringify((rs.js.gestor || {}).fijas));
}

// ── D · LOS MODOS ─────────────────────────────────────────────────────
console.log('\nD · los modos desde la nota, el largo y el número libre');
if (ENCENDIDO) {
  const cli = clienteDe('KARLA ALVAREZ RUIZ', '01-01-09364-1709401', '8341112200');
  const NOTAS = [['', 'favor'], ['el numero que tengo esta apagado', 'telefono-muerto'], ['me dijo que le iba a avisar, quedo de avisarle', 'quedo-de-avisarle'],
                 ['dice que no la conoce', 'cierre'], ['ella no contesto el recado', 'favor'], ['el cliente debe 3 pagos de 450 y no contesta', 'favor'],
                 // Las que leerNotaRecadoIA no reconoce (leerNotaDelRecado): también cierre.
                 ['no sabe quién es', 'cierre'], ['dice que no es su familiar', 'cierre'], ['ya no tiene trato con ella', 'cierre'], ['dijo que se equivocaron de número', 'cierre'],
                 // Y el teléfono del cliente que no sirve, como lo escribe el gestor (con el
                 // orden de casoGestorIA: cierre y quedó de avisarle mandan; un «no entra»
                 // sin teléfono no cuenta).
                 ['el número de ella ya no entra', 'telefono-muerto'], ['su cel ya no funciona', 'telefono-muerto'], ['no entran las llamadas', 'telefono-muerto'],
                 ['quedó de avisarle pero su número ya no entra', 'quedo-de-avisarle'], ['no la conoce y el número ya no entra', 'cierre'], ['no entra a trabajar hasta las tres', 'favor'],
                 // («dejé de mandarle» es del gestor: no frena.)
                 ['dejé de mandarle mensajes la semana pasada', 'favor'],
                 // El teléfono que no sirve es el de la referencia, o la llamada sí
                 // entró: favor (el teléfono muerto le afirmaría algo falso del cliente).
                 ['le marqué a la referencia y su número no entra', 'favor'], ['el telefono de la ref no funciona', 'favor'],
                 ['contesto la llamada pero dijo que no sirve de nada', 'favor'], ['la referencia tiene el cel apagado', 'favor']];
  const malD = [];
  for (const [nota, modo] of NOTAS) for (const extension of ['normal', 'corto', 'detallado']) {
    const r = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'Andrea Alvarez Lucas', refContexto: nota, extension }, ahora: aLas(1, 11) }), { final: true });
    const t = String((r.js.final || {}).texto || '');
    const p = SERV.find(x => x.id === (r.js.recado || {}).id);
    const largo = extension === 'corto' ? 'corto' : 'normal';
    if (r.js.modelo !== 'banco-recado' || !p) { malD.push(`«${nota}»/${extension}: no salió del banco`); continue; }
    if (p.modo !== modo || r.js.recado.modo !== modo) malD.push(`«${nota}»/${extension}: modo ${p.modo} (esperado ${modo})`);
    if (p.largo !== largo && SERV.some(x => x.modo === modo && x.largo === largo)) malD.push(`«${nota}»/${extension}: largo ${p.largo} (esperado ${largo})`);
    if (/otra vez|nuevamente|de nuevo le escribo/i.test(t)) malD.push(`«${nota}»: dice que insiste («otra vez»)`);
    if (/\bdebe\b|\bpagos?\b|\d|450/.test(t)) malD.push(`«${nota}»: la nota se coló en el texto`);
  }
  ok(!malD.length, `${NOTAS.length} notas × 3 extensiones por el handler: el modo de leerNotaRecadoIA (favor, teléfono muerto, quedó de avisarle, cierre) y el de las frases que no reconoce («ya no entra», «no sabe quién es»…), el teléfono de la referencia o una llamada que sí entró no son teléfono muerto, «ella no contestó» sin «otra vez», Corto → corto y Normal/Detallado → normal, y el texto de la nota nunca entra («debe 3 pagos de 450»)`, malD.join(' · '));
  const rn = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'Andrea', refContexto: 'pidio que no le escriba' }, ahora: aLas(1, 11) }), { final: true });
  ok(!!rn.js.aviso && !rn.js.final && !rn.js.memoriaEscrita, '«pidió que no le escriba»: el freno de siempre (aviso, sin mensaje ni memoria)', rn.body.slice(0, 120));
  // El freno con las frases que leerNotaRecadoIA no reconoce, por la ficha y por
  // el número libre (que no tenía freno: el modelo lo escribía igual).
  const FRENOS = ['dijo que no le volviera a escribir', 'me pidió no volver a escribirle', 'ya no le escribas', 'me bloqueó', 'dijo que la dejen de molestar'];
  const malF = [];
  for (const nota of FRENOS) for (const extra of [{ final: true }, { solo_prompt: true }]) {
    const antes = llamadasModelo;
    const r = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'Andrea', refContexto: nota }, ahora: aLas(1, 11) }), extra);
    if (!r.js.aviso || r.js.final || r.js.memoriaEscrita || r.js.userPrompt || llamadasModelo !== antes) malF.push(`ficha «${nota}»: ${r.body.slice(0, 80)}`);
  }
  for (const detalle of ['pidió que no le escriba', ...FRENOS]) {
    const antes = llamadasModelo;
    const r = await pedir(handler, crudoLibreDe({ nombre: 'Juan Perez', tel: '8349998877', detalle, ahora: aLas(1, 11) }), { final: true });
    if (!r.js.aviso || r.js.final || r.js.memoriaEscrita || llamadasModelo !== antes) malF.push(`libre «${detalle}»: ${r.body.slice(0, 80)}`);
  }
  ok(!malF.length, `el freno de la nota (aviso, sin modelo ni memoria) con ${FRENOS.length} frases más por la ficha, y en «Un número libre» (${FRENOS.length + 1} frases), que no tenía freno`, malF.join(' · '));
  // El número libre: los tratos y anotaciones tecleados en «A quién buscas» no llegan al texto.
  const malL = [];
  for (const [nombre, esperado] of [['Sr. Juan Perez', 'señor Juan Perez'], ['Lic. Mario Ruiz', 'señor Mario Ruiz'], ['señorita Laura Gomez', 'señorita Laura Gomez'], ['Karla (la hija)', 'señorita Karla'], ['Juan y Maria Perez', 'señor Juan Perez']]) {
    const r = await pedir(handler, crudoLibreDe({ nombre, tel: '8349998878', ahora: aLas(1, 12) }), { solo_prompt: true });
    const t = String(r.js.userPrompt || '');
    if (r.js.modelo !== 'banco-recado' || !t.includes(esperado) || /\bSr\.|\bLic\.|\(|hija|señorita Laura Señorita| y Perez/.test(t)) malL.push(`«${nombre}»: ${r.js.modelo} «${t.slice(0, 140)}»`);
  }
  ok(!malL.length, '«Un número libre»: «Sr.», «Lic.», «señorita», «(la hija)» y «Juan y Maria» tecleados no llegan al texto («el señor Juan Perez», «la señorita Karla»)', malL.join(' · '));
  // El largo: si no queda del pedido, el otro largo del mismo modo (un conjunto con solo normales de cierre).
  const soloNormal = LISTA.filter(p => !(p.modo === 'cierre' && p.largo === 'corto'));
  const ent = desdeCrudoIA(crudoDe({ cliente: cli, hoja: { refNombre: 'Andrea', refContexto: 'no la conoce', extension: 'corto' }, ahora: aLas(1, 11) })).entrada;
  const x = await conReloj(aLas(1, 11), () => R.armarRecadoBanco(ent, { lista: soloNormal }));
  ok(!!x && x.largo === 'normal' && x.diag.largoPedido === 'corto', 'sin plantillas cortas del modo, sale una normal del mismo modo', JSON.stringify(x && x.diag));
  // El número libre: sin nombre de la referencia, la semilla es su teléfono.
  const rl = await pedir(handler, crudoLibreDe({ nombre: 'JUAN CARLOS MENDOZA RIOS', tel: '8347778899', ahora: aLas(1, 12) }), { final: true });
  const tl = String((rl.js.final || {}).texto || '');
  ok(rl.js.modelo === 'banco-recado' && rl.js.recado.nombreRef === 'no' && rl.js.recado.telefonoRef === 'sí' && /el señor Juan Carlos Mendoza|al señor Juan Carlos Mendoza|del señor Juan Carlos Mendoza/.test(tl),
     '«Un número libre» como referencia: del banco, sin nombre de la referencia, «el señor Juan Carlos Mendoza»', tl.slice(0, 160));
  // Sin nombre del gestor, el modelo (y el diagnóstico lo dice).
  const rg = await pedir(handler, crudoDe({ cliente: cli, hoja: { refNombre: 'Andrea' }, gestor: '', ahora: aLas(1, 11) }), { final: true });
  ok(rg.js.modelo !== 'banco-recado' && /BANCO DE RECADOS\n  no aplica: sin nombre del gestor/.test(rg.js.diagnostico || ''), 'sin nombre del gestor: el modelo, y el diagnóstico dice «no aplica: sin nombre del gestor»', (rg.js.diagnostico || '').slice(-160));
}

// ── E · LA SELECCIÓN POR EL HANDLER ───────────────────────────────────
console.log('\nE · la selección por el handler, con la memoria que escribe (como la hoja de Kotlin)');
function prng(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const memoriaSobre = store => ({ leer: k => store[k] ?? null, escribir: (k, v) => { store[k] = String(v); }, borrar: k => { delete store[k]; } });
function mandar(store, tel, texto, cuando) { agregarTurnoIA(memoriaSobre(store), 'tel:' + tel, 'gestor', texto, () => cuando); }
const grupoDe = (modo, largo, conNombre) => LISTA.filter(p => p.modo === modo && p.largo === largo && (!p.requiere_nombre_ref || conNombre)).map(p => p.id);
if (ENCENDIDO && DEL_MODULO) {
  // E1 · 40 referencias de 15 clientes en 30 días.
  const NOMBRES_CLI = ['KARLA ALVAREZ RUIZ', 'JUAN HUMBERTO PEREZ LUNA', 'ELIDIA LIZBETH ALVAREZ SIFUENTES', 'MARIA GUADALUPE TORRES LUNA', 'JOSE LUIS HERNANDEZ CRUZ',
    'ROSA ELENA MARTINEZ PEREZ', 'XIUHTEC OCELOTL QUAUH', 'FRANCISCO JAVIER RAMIREZ LUNA', 'KENIA JUDITH RUVALCABA HERNANDEZ', 'MA. DE JESUS LOPEZ',
    'PEDRO SALAS GARZA', 'LETICIA CANTU REYNA', 'ALVAREZ SIFUENTES NORMA ALICIA', 'RAUL MEDINA TREVIÑO', 'BRENDA ESMERALDA OCHOA'];
  const REF_NOMBRES = ['Andrea Alvarez Lucas', 'Referencia sin nombre', 'JUANA PEREZ (hermana) 8341234567', 'Juan Carlos Ramirez', 'Herlinda - hermana', 'ROSA MARIA DELGADO', '', 'Martha Cisneros'];
  const clientes = NOMBRES_CLI.map((n, i) => ({ cliente: clienteDe(n, `01-01-0936${String(i).padStart(2, '0')}-17094${String(i).padStart(2, '0')}`, '83411122' + String(i).padStart(2, '0')), clave: '-C' + i }));
  const refs = [];
  for (let i = 0; i < 40; i++) {
    const c = i < 30 ? Math.floor(i / 3) : 10 + Math.floor((i - 30) / 2);
    refs.push({ i, c, tel: '84' + String(20000000 + i * 7919).slice(-8), nombre: REF_NOMBRES[i % REF_NOMBRES.length], veces: 0 });
  }
  const store = {}, envios = [], malRegen = [], malMismo = [];
  const rnd = prng(457);
  let generaciones = 0, regeneraciones = 0, otraAlRegenerar = 0, delBanco = 0, mismoClienteDias = 0, sinSalida = 0, cambiosDeLargo = 0, frenos = 0;
  const malFreno = [];
  const recibido = new Map();   // tel|modo|largo|conNombre → Set (lo que recibió en la vuelta, como lo lleva el checador)
  const ordenDe = new Map();    // tel|modo|largo|conNombre → [ids en el orden en que llegaron]
  const llave = (tel, modo, largo, cn) => `${tel}|${modo}|${largo}|${cn}`;
  // Lo que puede recibir ese teléfono sin repetir (los dos largos del modo): lo
  // que le falta de la vuelta o, con la vuelta completa, todo menos sus últimas
  // (la mitad del grupo, al menos una), que pesan más que la otra referencia.
  const disponibles = (tel, modo, cn) => R.LARGOS_RECADO.flatMap(l => {
    const g = grupoDe(modo, l, cn); const k = llave(tel, modo, l, cn); const ya = recibido.get(k) || new Set();
    const v = g.filter(id => !ya.has(id)); if (v.length) return v;
    const o = ordenDe.get(k) || [], ult = new Set();
    for (let i = o.length - 1; i >= 0 && ult.size < Math.max(1, Math.floor(g.length / 2)); i--) ult.add(o[i]);
    return g.filter(id => !ult.has(id));
  });
  for (let dia = 0; dia < 30; dia++) {
    // Unas referencias al día; cada tres días, las dos o tres de un mismo cliente seguidas.
    const hoy = [];
    const n = 4 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) hoy.push(refs[Math.floor(rnd() * refs.length)]);
    if (dia % 3 === 0) { const c = Math.floor(rnd() * 15); hoy.push(...refs.filter(r => r.c === c)); }
    // Por referencia, hoy: la última que se le generó y TODAS las que se le
    // mandaron (la verdad, no lo que el servidor recuerda: con «la última
    // generada» a secas, una mandada y luego regenerada dejaba de contar).
    const generadoHoy = new Map();
    let minuto = 0;
    const revisarMismoCliente = (ref, d) => {
      const otros = new Set([...generadoHoy].filter(([t, x]) => t !== ref.tel && x.c === ref.c).flatMap(([, x]) => [x.id, ...x.mandadas]));
      if (otros.size) mismoClienteDias++;
      if (otros.has(d.id)) {
        const alternativas = disponibles(ref.tel, d.modo, d.nombreRef === 'sí').filter(id => !otros.has(id));
        if (alternativas.length) malMismo.push(`día ${dia} cliente ${ref.c} (${ref.tel}): ${d.id}, que ya tenía otra referencia suya hoy (quedaba ${alternativas.join(', ')})`);
        else sinSalida++;
      }
      const g = generadoHoy.get(ref.tel) || { c: ref.c, id: '', mandadas: new Set() };
      g.id = d.id; generadoHoy.set(ref.tel, g);
      if (d.cambioDeLargo) cambiosDeLargo++;
    };
    for (const ref of hoy) {
      const cl = clientes[ref.c];
      const nota = ref.veces === 0 ? '' : ['', '', 'el numero esta apagado', 'quedo de avisarle', ''][Math.floor(rnd() * 5)];
      const extension = rnd() < 0.3 ? 'corto' : 'normal';
      const hoja = { refTel: ref.tel, refNombre: ref.nombre, refContexto: nota, extension };
      const cuando = () => aLas(dia, 9) + (minuto += 17) * 60e3;
      const r1 = await pedir(handler, crudoDe({ cliente: cl.cliente, clave: cl.clave, hoja, ahora: cuando(), store }), { final: true });
      generaciones++;
      guardar(store, r1.js);
      // El freno por referencia: solo si ese teléfono ya recibió el seguimiento
      // de «quedó de avisarle» (aquí no hay cierres ni «no contestó»; cada
      // referencia es de un solo cliente).
      const yaQ = envios.some(e => e.tel === ref.tel && e.modo === 'quedo-de-avisarle');
      if (!!r1.js.aviso !== yaQ) malFreno.push(`día ${dia} ${ref.tel} «${nota}»: ${r1.js.aviso ? 'frenó sin haber recibido el seguimiento' : 'no frenó y ya recibió el seguimiento'}`);
      if (r1.js.aviso) { frenos++; continue; }
      if (r1.js.modelo !== 'banco-recado') continue;
      delBanco++;
      const d1 = r1.js.recado;
      const otrosAntes = new Set([...generadoHoy].filter(([t, x]) => t !== ref.tel && x.c === ref.c).flatMap(([, x]) => [x.id, ...x.mandadas]));
      revisarMismoCliente(ref, d1);
      let r = r1;
      // Regenerar (sin mandar) una de cada cuatro.
      if (rnd() < 0.25) {
        const r2 = await pedir(handler, crudoDe({ cliente: cl.cliente, clave: cl.clave, hoja, ahora: cuando(), store }), { final: true });
        generaciones++; regeneraciones++; delBanco += r2.js.modelo === 'banco-recado' ? 1 : 0;
        guardar(store, r2.js);
        const cn = d1.nombreRef === 'sí';
        const ya = recibido.get(llave(ref.tel, d1.modo, d1.largo, cn)) || new Set();
        const grupo = grupoDe(d1.modo, d1.largo, cn);
        const pendientes = grupo.filter(id => !ya.has(id));
        const alternativas = (pendientes.length ? pendientes : grupo.filter(id => id !== [...ya].pop())).filter(id => id !== d1.id && !otrosAntes.has(id));
        if (r2.js.recado.id !== d1.id) otraAlRegenerar++;
        else if (alternativas.length) malRegen.push(`día ${dia} ${ref.tel}: regenerar dio otra vez ${d1.id} (quedaba ${alternativas.join(', ')})`);
        revisarMismoCliente(ref, r2.js.recado);
        r = r2;
      }
      // Mandar (casi siempre): el turno queda en el historial de ese teléfono.
      if (rnd() < 0.85) {
        const d = r.js.recado;
        mandar(store, ref.tel, r.js.final.texto, cuando());
        ref.veces++;
        const cn = d.nombreRef === 'sí';
        const k = llave(ref.tel, d.modo, d.largo, cn);
        const ya = recibido.get(k) || new Set();
        if (ya.size >= grupoDe(d.modo, d.largo, cn).length) ya.clear();
        ya.add(d.id); recibido.set(k, ya);
        ordenDe.set(k, [...(ordenDe.get(k) || []), d.id]);
        generadoHoy.get(ref.tel).mandadas.add(d.id);
        envios.push({ tel: ref.tel, modo: d.modo, largo: d.largo, conNombre: cn, id: d.id, dia });
      }
    }
  }
  const rep = repeticionesAntesDeAgotar(envios, LISTA);
  const tels = new Set(envios.map(e => e.tel)).size;
  ok(delBanco + frenos === generaciones && envios.length > 80 && tels >= 30, `${generaciones} generaciones (${regeneraciones} regeneraciones), ${envios.length} recados mandados a ${tels} teléfonos de 15 clientes en 30 días, todos del banco (${frenos} frenados por referencia)`, `${delBanco} del banco, ${frenos} frenos`);
  ok(malFreno.length === 0 && frenos > 0, `el freno por referencia en la serie: frena justo cuando el teléfono ya recibió el seguimiento de «quedó de avisarle» (${frenos} veces), y nunca antes`, malFreno.slice(0, 4).join(' · '));
  ok(rep.length === 0, 'al mismo teléfono, ninguna plantilla otra vez antes de agotar su grupo (modo + largo), y la vuelta nueva no empieza con la última que recibió', rep.slice(0, 4).join(' · '));
  ok(malMismo.length === 0 && mismoClienteDias > 10,
     `dos referencias del mismo cliente el mismo día: distinta de lo que las otras recibieron o se les generó hoy, siempre que alguna lo permita sin repetirle al teléfono ni darle su última (${mismoClienteDias} generaciones con otra referencia del cliente hoy; ${cambiosDeLargo} salieron del otro largo para lograrlo; ${sinSalida} sin salida posible)`, malMismo.slice(0, 4).join(' · '));
  ok(malRegen.length === 0 && otraAlRegenerar > 0, `regenerar sin mandar da otra cuando queda otra pendiente (${otraAlRegenerar} de ${regeneraciones})`, malRegen.slice(0, 4).join(' · '));

  // E2 · regenerar no gasta: X sin mandar, Y mandada; al día siguiente sale X; luego la vuelta nueva no empieza con X.
  {
    const st = {}, cl = clienteDe('KARLA ALVAREZ RUIZ', '01-01-09364-1709499', '8341119999'), tel = '8349990001';
    const hoja = { refTel: tel, refNombre: 'Andrea Alvarez Lucas', extension: 'normal' };
    const gen = async ahora => { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E2', hoja, ahora, store: st }), { final: true }); guardar(st, r.js); return r; };
    const g1 = await gen(aLas(40, 10)); const g2 = await gen(aLas(40, 10.2));
    mandar(st, tel, g2.js.final.texto, aLas(40, 10.25));
    const grupo = grupoDe('favor', 'normal', true);
    const serie = [g2.js.recado.id];
    let ahora = aLas(41, 10);
    while (serie.length < grupo.length) { const g = await gen(ahora); serie.push(g.js.recado.id); mandar(st, tel, g.js.final.texto, ahora + 60e3); ahora += 864e5; }
    const gN = await gen(ahora);
    ok(g1.js.recado.id !== g2.js.recado.id && serie.includes(g1.js.recado.id) && new Set(serie).size === grupo.length && gN.js.recado.id !== serie[serie.length - 1] && gN.js.recado.reinicio,
       `regenerar no gasta: ${g1.js.recado.id} (sin mandar) y ${g2.js.recado.id} (mandada); los días siguientes sale lo que faltaba, ${g1.js.recado.id} incluida, y la vuelta nueva empieza con otra que la última (${gN.js.recado.id})`,
       `${g1.js.recado.id} · ${serie.join(', ')} · ${gN.js.recado.id} reinicio=${gN.js.recado.reinicio}`);
    // solo_prompt = final con la misma memoria.
    const sp = await pedir(handler, crudoDe({ cliente: cl, clave: '-E2', hoja, ahora: ahora + 60e3, store: st }), { solo_prompt: true });
    const fi = await pedir(handler, crudoDe({ cliente: cl, clave: '-E2', hoja, ahora: ahora + 60e3, store: st }), { final: true });
    ok(sp.js.modelo === 'banco-recado' && sp.js.systemPrompt === 'BANCO · ' + fi.js.recado.id && sp.js.userPrompt === fi.js.final.texto, 'solo_prompt enseña «BANCO · id» y el mismo texto que el modo final', sp.js.systemPrompt);
  }
  // E3 · dos referencias del mismo cliente, seguidas, y la segunda regenerando.
  {
    const st = {}, cl = clienteDe('JUAN HUMBERTO PEREZ LUNA', '01-01-09364-1709498', '8341119998');
    const gen = async (tel, ahora) => { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E3', hoja: { refTel: tel, refNombre: 'Rosa', extension: 'normal' }, ahora, store: st }), { final: true }); guardar(st, r.js); return r; };
    const a = await gen('8349990011', aLas(42, 10)); mandar(st, '8349990011', a.js.final.texto, aLas(42, 10.05));
    const b1 = await gen('8349990012', aLas(42, 10.2)); const b2 = await gen('8349990012', aLas(42, 10.3));
    ok(a.js.recado.id !== b1.js.recado.id && a.js.recado.id !== b2.js.recado.id, `dos referencias del mismo cliente el mismo día: ${a.js.recado.id} y ${b1.js.recado.id} (al regenerar la segunda, ${b2.js.recado.id}: nunca la de la primera)`);
  }
  // E3b · lo MANDADO hoy cuenta, no solo la última generada: (1) A recibe X y
  // se le regenera Y sin mandarla; B no recibe ni X ni Y. (2) A recibe X, B
  // recibe Y, A recibe otro recado de otro modo; C no recibe ni X ni Y.
  {
    const cl = clienteDe('JUAN HUMBERTO PEREZ LUNA', '01-01-09364-1709491', '8341119991');
    const malV = [];
    for (let k = 0; k < 6; k++) {
      const st = {}, tA = '83599701' + k + '1', tB = '83599701' + k + '2', tC = '83599701' + k + '3';
      const gen = async (tel, ahora, extra = {}) => { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E3b', hoja: { refTel: tel, refNombre: 'Rosa', extension: 'normal', ...extra }, ahora, store: st }), { final: true }); guardar(st, r.js); return r; };
      const a1 = await gen(tA, aLas(50 + k, 10)); mandar(st, tA, a1.js.final.texto, aLas(50 + k, 10.02));
      const a2 = await gen(tA, aLas(50 + k, 10.2));
      const b = await gen(tB, aLas(50 + k, 10.4));
      if ([a1.js.recado.id, a2.js.recado.id].includes(b.js.recado.id)) malV.push(`(1) A ${a1.js.recado.id} mandada, ${a2.js.recado.id} regenerada · B ${b.js.recado.id}`);
      const st2 = {};
      const gen2 = async (tel, ahora, extra = {}) => { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E3c', hoja: { refTel: tel, refNombre: 'Rosa', extension: 'normal', ...extra }, ahora, store: st2 }), { final: true }); guardar(st2, r.js); return r; };
      const x1 = await gen2(tA, aLas(60 + k, 10)); mandar(st2, tA, x1.js.final.texto, aLas(60 + k, 10.02));
      const y1 = await gen2(tB, aLas(60 + k, 10.2)); mandar(st2, tB, y1.js.final.texto, aLas(60 + k, 10.22));
      const x2 = await gen2(tA, aLas(60 + k, 12), { refContexto: 'quedo de avisarle' }); mandar(st2, tA, x2.js.final.texto, aLas(60 + k, 12.02));
      const c = await gen2(tC, aLas(60 + k, 13));
      if ([x1.js.recado.id, y1.js.recado.id].includes(c.js.recado.id)) malV.push(`(2) A ${x1.js.recado.id}→${x2.js.recado.id} · B ${y1.js.recado.id} · C ${c.js.recado.id} (${c.js.recado.largo})`);
    }
    ok(!malV.length, 'lo MANDADO hoy a otra referencia del cliente cuenta aunque después se le generara otra (regenerar, otro modo): 6 + 6 series', malV.join(' · '));
  }
  // E3c · la vuelta nueva no empieza con su última aunque la otra del grupo la
  // tenga otra referencia del cliente hoy: sale del otro largo (A recibe su
  // grupo entero, uno por día; B del mismo cliente recibe hoy; A otra vez hoy).
  // El caso solo se da con un grupo de DOS (con más, siempre queda otra): el de
  // dos del conjunto, por la nota y la Extensión que lo piden.
  {
    const NOTA_DE = { favor: '', 'telefono-muerto': 'el numero esta apagado', 'quedo-de-avisarle': 'quedo de avisarle', cierre: 'dice que no la conoce' };
    const g2 = R.MODOS_RECADO.flatMap(m => R.LARGOS_RECADO.map(l => ({ m, l, n: grupoDe(m, l, true).length }))).find(x => x.n === 2);
    const cl = clienteDe('JUAN HUMBERTO PEREZ LUNA', '01-01-09364-1709492', '8341119992');
    const malU = [];
    let otroLargo = 0;
    if (!g2) console.log('  · ningún modo y largo tiene un grupo de dos: el caso de E3c no se puede dar');
    for (let k = 0; g2 && k < 20; k++) {
      const st = {}, tA = '83499901' + String(k).padStart(2, '0'), tB = '83499902' + String(k).padStart(2, '0');
      const gen = async (tel, ahora) => { const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E3u', hoja: { refTel: tel, refNombre: 'Rosa', extension: g2.l, refContexto: NOTA_DE[g2.m] }, ahora, store: st }), { final: true }); guardar(st, r.js); return r; };
      const serie = [];
      for (let dd = 1; dd <= g2.n; dd++) { const a = await gen(tA, aLas(70 + dd, 10)); mandar(st, tA, a.js.final.texto, aLas(70 + dd, 10.02)); serie.push(a.js.final.texto); }
      const dia = 71 + g2.n;
      const b = await gen(tB, aLas(dia, 10)); mandar(st, tB, b.js.final.texto, aLas(dia, 10.02));
      const a3 = await gen(tA, aLas(dia, 11));
      if (a3.js.final.texto === serie[serie.length - 1]) malU.push(`${tA}: ${a3.js.recado.id} otra vez, el mismo texto que ayer`);
      if (a3.js.recado.cambioDeLargo) otroLargo++;
    }
    if (g2) ok(!malU.length && otroLargo > 0, `la vuelta nueva de un teléfono no empieza con su último texto aunque la otra plantilla del grupo la tenga hoy otra referencia del cliente (${g2.m}/${g2.l}, grupo de 2; 20 series; ${otroLargo} salieron del otro largo)`, malU.slice(0, 3).join(' · '));
    // Y si los dos largos están así, gana no darle su última (la selección pura):
    // vuelta completa, sus últimas por un lado y las demás de otra referencia del
    // cliente hoy por el otro.
    const g = R.grupoDeRecado({ modo: 'favor', largo: 'normal', d: { franja: 'tarde', tnRef: '', cli: 'el señor Juan Perez', yo: 'Angel Ubaldo', yoPila: 'Angel' }, lista: LISTA });
    const ids = g.candidatas.map(x => x.p.id), ult = R.ultimasDe(ids, ids.length);
    const m = { secuencia: ids, mismoClienteHoy: ids.filter(id => !ult.has(id)), descartadas: [], recientes: [], arranques: [], estado: [], mandadasHoy: [] };
    const el = R.elegirRecado({ candidatas: g.candidatas, m, semilla: 'tel:8340000000', fecha: '2026-10-06', modo: 'favor', largo: 'normal', refCode: 'r', cliCode: 'c' });
    ok(ids.length >= 2 && !ult.has(el.id), `con los dos largos sin salida, gana no darle al teléfono su última: sale ${el.id}, de otra referencia del cliente hoy, y no ${[...ult].join('/')}`, JSON.stringify(el.diag.filtros) + ' ' + JSON.stringify(el.diag.sinEfecto));
  }
  // E3d · el mismo cliente por la ficha (con cuenta) y por «Un número libre» sin cuenta: se reconoce por el nombre.
  {
    const malL = [];
    for (let k = 0; k < 12; k++) {
      const st = {}, tA = '83499904' + String(k).padStart(2, '0'), tB = '83499905' + String(k).padStart(2, '0');
      const a = await pedir(handler, crudoDe({ cliente: clienteDe('KARLA ALVAREZ RUIZ', '01-01-09364-1709493', '8341119993'), clave: '-E3d', hoja: { refTel: tA, refNombre: '' }, ahora: aLas(80, 10), store: st }), { final: true });
      guardar(st, a.js); mandar(st, tA, a.js.final.texto, aLas(80, 10.02));
      // Cuatro recados a referencias de otros clientes en medio: la de A ya no
      // es de «lo último que salió», solo la regla del mismo cliente la evita.
      for (let i = 0; i < 4; i++) {
        const tel = '83600' + String(30000 + k * 10 + i).slice(-5);
        const r = await pedir(handler, crudoDe({ cliente: clienteDe(['PEDRO SALAS GARZA', 'LETICIA CANTU REYNA', 'RAUL MEDINA TREVIÑO', 'BRENDA OCHOA RIOS'][i], '01-01-09366-17096' + k + i, '83411177' + k + i), clave: '-Od' + i, hoja: { refTel: tel, refNombre: 'Martha Cisneros' }, ahora: aLas(80, 10.2 + i * 0.1), store: st }), { final: true });
        guardar(st, r.js); mandar(st, tel, r.js.final.texto, aLas(80, 10.25 + i * 0.1));
      }
      const b = await pedir(handler, crudoLibreDe({ nombre: ['KARLA ALVAREZ RUIZ', 'Karla Alvarez', 'ALVAREZ RUIZ KARLA'][k % 3], tel: tB, ahora: aLas(80, 11), store: st }), { final: true });
      guardar(st, b.js);
      if (a.js.recado.id === b.js.recado.id) malL.push(`${tB}: ${b.js.recado.id} por la ficha y por el número libre`);
    }
    ok(!malL.length, 'el mismo cliente por la ficha y por «Un número libre» sin cuenta («KARLA ALVAREZ RUIZ», «Karla Alvarez», «ALVAREZ RUIZ KARLA»): plantillas distintas (12 pares)', malL.join(' · '));
  }
  // E3e · el estado guarda a la otra referencia del cliente aunque en medio salgan 20 recados a otras.
  {
    const malE = [];
    for (let k = 0; k < 4; k++) {
      const st = {}, K = clienteDe('JUAN HUMBERTO PEREZ LUNA', '01-01-09364-17094' + (80 + k), '8341119998');
      const tA = '83599' + String(20000 + k * 2).slice(-5), tB = '83599' + String(20001 + k * 2).slice(-5);
      const a = await pedir(handler, crudoDe({ cliente: K, clave: '-E3e', hoja: { refTel: tA, refNombre: 'Rosa' }, ahora: aLas(90 + k, 9), store: st }), { final: true });
      guardar(st, a.js); mandar(st, tA, a.js.final.texto, aLas(90 + k, 9.02));
      for (let i = 0; i < 20; i++) {
        const tel = '83600' + String(20000 + k * 100 + i).slice(-5);
        const r = await pedir(handler, crudoDe({ cliente: clienteDe('PEDRO SALAS GARZA', '01-01-09365-1709' + String(600 + i), '83411100' + String(10 + i)), clave: '-O' + i, hoja: { refTel: tel, refNombre: 'Martha Cisneros' }, ahora: aLas(90 + k, 9.1 + i * 0.2), store: st }), { final: true });
        guardar(st, r.js);
      }
      const b = await pedir(handler, crudoDe({ cliente: K, clave: '-E3e', hoja: { refTel: tB, refNombre: 'Rosa' }, ahora: aLas(90 + k, 14), store: st }), { final: true });
      if (b.js.recado.id === a.js.recado.id) malE.push(`${tB}: ${b.js.recado.id}, la de A`);
    }
    ok(!malE.length, `con 20 recados a otras referencias en medio, la otra referencia del cliente sigue en el estado (caben ${R.ESTADO_MAX}; salen primero las de otros días)`, malE.join(' · '));
    // El recorte: las de otros días salen antes que las de hoy.
    const hoy = aLas(95, 10), ayer = aLas(94, 10);
    const ents = Array.from({ length: R.ESTADO_MAX + 3 }, (_, i) => ({ r: 'r' + i, c: 'c', n: '', id: LISTA[0].id, t: i < 3 ? hoy : ayer, d: [], m: [] }));
    const rec = R.recortarEstado(ents, ahoraLocal(new Date(hoy)).fecha);
    ok(rec.length === R.ESTADO_MAX && ['r0', 'r1', 'r2'].every(r => rec.some(e => e.r === r)), 'al recortar el estado salen primero las de otros días (las de hoy se quedan aunque sean las más viejas)');
  }
  // E4 · referencias de clientes distintos, seguidas: la segunda no abre como la primera.
  {
    const st = {}, ids = [];
    for (let i = 0; i < 3; i++) {
      const cl = clienteDe(['PEDRO SALAS GARZA', 'LETICIA CANTU REYNA', 'RAUL MEDINA TREVIÑO'][i], '01-01-09364-17094' + (70 + i), '83411199' + (70 + i));
      const tel = '83499900' + (20 + i);
      const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E4' + i, hoja: { refTel: tel, refNombre: 'Martha Cisneros', extension: 'normal' }, ahora: aLas(43, 10 + i * 0.3), store: st }), { final: true });
      guardar(st, r.js); mandar(st, tel, r.js.final.texto, aLas(43, 10.1 + i * 0.3)); ids.push(r.js.recado.id);
    }
    ok(ids[0] !== ids[1], `otra referencia (de otro cliente), enseguida: otra apertura que la anterior (${ids.join(', ')})`);
  }
  // E5 · el estado sobrevive a un recado por el modelo.
  {
    const st = {}, cl = clienteDe('KARLA ALVAREZ RUIZ', '01-01-09364-1709497', '8341119997');
    const hojaA = { refTel: '8349990031', refNombre: 'Andrea Alvarez Lucas', extension: 'normal' };
    const a1 = await pedir(handler, crudoDe({ cliente: cl, clave: '-E5', hoja: hojaA, ahora: aLas(44, 10), store: st }), { final: true }); guardar(st, a1.js);
    const m = await pedir(handler, crudoDe({ cliente: cl, clave: '-E5', hoja: { refTel: '8349990032', refNombre: 'Rosa' }, gestor: '', ahora: aLas(44, 10.1), store: st }), { final: true }); guardar(st, m.js);
    const m2 = await pedir(handler, crudoDe({ cliente: cl, clave: '-E5', hoja: { refTel: '8349990033', refNombre: 'Rosa' }, gestor: '', ahora: aLas(44, 10.15), store: st }), { final: true }); guardar(st, m2.js);
    const a2 = await pedir(handler, crudoDe({ cliente: cl, clave: '-E5', hoja: hojaA, ahora: aLas(44, 10.2), store: st }), { final: true });
    ok(m.js.modelo !== 'banco-recado' && (m.js.palancas || []).some(x => x.startsWith(R.PALANCA_RECADO_YA)) && a2.js.recado.soltada === a1.js.recado.id && a2.js.recado.id !== a1.js.recado.id,
       'el estado («recado-ya:») sobrevive a dos recados por el modelo: al volver a la referencia, la que no se mandó se evita', `${a1.js.recado.id} → ${a2.js.recado.id} soltada=${a2.js.recado.soltada}`);
  }
  // E6 · el nombre del cliente y de la referencia, fuera de la memoria de variedad de todos los recados.
  {
    const st = {};
    const cl = clienteDe('ELIDIA LIZBETH ALVAREZ SIFUENTES', '01-01-09364-1709496', '8341119996');
    const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E6', hoja: { refTel: '8349990041', refNombre: 'Guadalupe Torres Luna' }, ahora: aLas(45, 10), store: st }), { final: true });
    guardar(st, r.js);
    const v = String(st['iaVar:recado'] || '');
    ok(!!v && !/Elidia|Lizbeth|Alvarez|Sifu|Guadalupe/.test(v), 'el nombre del cliente y el de la referencia no quedan en la memoria de variedad de todos los recados (ni el pedazo que deja el recorte a 110)', v.slice(0, 160));
  }
  // E8 · el freno por referencia, con lo que ese teléfono ya recibió (r-ley: un
  // recado y a lo más un seguimiento; si no contestó, no se insiste; después del
  // cierre, nada). El aviso, sin texto, sin memoria y sin modelo, también por
  // el camino del modelo (sin nombre del gestor). Y su negativa: sin el freno,
  // las mismas series dan un recado nuevo cada vez.
  {
    const st = {};
    const K = clienteDe('KARLA ALVAREZ RUIZ', '01-01-09364-1709470', '8341117001');
    const K2 = clienteDe('JUAN HUMBERTO PEREZ LUNA', '01-01-09364-1709471', '8341117002');
    const hojaDe = (tel, nota) => ({ refTel: tel, refNombre: 'Rosa', refContexto: nota, extension: 'normal' });
    const gen = async (tel, nota, ahora, { extra = { final: true }, gestor = 'Angel Ubaldo', cliente = K } = {}) => {
      const r = await pedir(handler, crudoDe({ cliente, clave: '-E8' + cliente.numCliente.slice(-2), hoja: hojaDe(tel, nota), gestor, ahora, store: st }), extra);
      if (extra.final) guardar(st, r.js);
      return r;
    };
    const enviar = (tel, r, ahora) => mandar(st, tel, r.js.final.texto, ahora);
    // Sin el freno (la prueba negativa) y con él, por armarRecadoBanco directo.
    const directo = async (tel, nota, ahora, sinFreno, cliente = K) => {
      const crudo = crudoDe({ cliente, clave: '-E8' + cliente.numCliente.slice(-2), hoja: hojaDe(tel, nota), ahora, store: st });
      const porque = {};
      const x = await conReloj(ahora, () => R.armarRecadoBanco(desdeCrudoIA(crudo).entrada, { crudo, porque, sinFreno }));
      return { x, porque };
    };
    const modoDe = r => (SERV.find(p => p.id === (r.js.recado || {}).id) || {}).modo || '';
    const dm = ms => { const [, mm, dd] = ahoraLocal(new Date(ms)).fecha.split('-'); return `${Number(dd)}/${Number(mm)}`; };
    const frenado = r => !!r.js.aviso && !r.js.final && !r.js.memoriaEscrita && !r.js.userPrompt;
    const malF = [];
    const espera = (que, r, cond, extra = '') => { if (!cond) malF.push(`${que}: ${extra || r.body.slice(0, 120)}`); };
    // 1) Después del cierre: nada. (Regenerar el cierre sin mandarlo no frena.)
    const t1 = '8349970011';
    const c1 = await gen(t1, 'dice que no la conoce', aLas(110, 10));
    const c2 = await gen(t1, 'dice que no la conoce', aLas(110, 10.1));
    espera('cierre regenerado sin mandar', c2, modoDe(c1) === 'cierre' && modoDe(c2) === 'cierre');
    enviar(t1, c2, aLas(110, 10.12));
    const antes1 = llamadasModelo;
    const d1 = await gen(t1, '', aLas(111, 10));
    const d1s = await gen(t1, '', aLas(111, 10), { extra: { solo_prompt: true } });
    const d1m = await gen(t1, '', aLas(111, 10), { gestor: '' });
    espera('favor al día siguiente del cierre', d1, frenado(d1) && d1.js.aviso.includes(c2.js.recado.id) && /cierre/.test(d1.js.aviso) && d1.js.aviso.includes('el ' + dm(aLas(110, 10.12))));
    espera('… en solo_prompt', d1s, frenado(d1s) && d1s.js.aviso === d1.js.aviso);
    espera('… por el camino del modelo (sin nombre del gestor)', d1m, frenado(d1m) && llamadasModelo === antes1);
    const n1 = await directo(t1, '', aLas(111, 10), true), s1 = await directo(t1, '', aLas(111, 10), false);
    espera('negativa del cierre', null, !!n1.x && !s1.x && !!s1.porque.freno, `sin freno ${n1.x && n1.x.id} · con freno ${JSON.stringify(s1.porque)}`);
    // 2) «ella no contestó» con un recado ya recibido: no se insiste. Sin ninguno, sí sale (el primero).
    const t2 = '8349970012', t2b = '8349970013';
    const f2 = await gen(t2, '', aLas(112, 10)); enviar(t2, f2, aLas(112, 10.02));
    const e2 = await gen(t2, 'ella no contesto el recado', aLas(113, 10));
    const e2b = await gen(t2b, 'ella no contesto el recado', aLas(113, 10));
    espera('«ella no contestó» después de un favor', e2, frenado(e2) && e2.js.aviso.includes(f2.js.recado.id) && /no contest/.test(e2.js.aviso));
    espera('«ella no contestó» sin nada recibido del banco', e2b, e2b.js.modelo === 'banco-recado' && modoDe(e2b) === 'favor');
    const n2 = await directo(t2, 'ella no contesto el recado', aLas(113, 10), true);
    espera('negativa de «no contestó»', null, !!n2.x, 'sin el freno no salió recado');
    // 3) «quedó de avisarle»: un seguimiento y ya (ni otro, ni un favor); un
    // cierre sí sale; y por OTRO cliente, al mismo teléfono, su seguimiento sí.
    const t3 = '8349970014';
    const f3 = await gen(t3, '', aLas(114, 10)); enviar(t3, f3, aLas(114, 10.02));
    const q1 = await gen(t3, 'quedo de avisarle', aLas(118, 10)); enviar(t3, q1, aLas(118, 10.02));
    const q2 = await gen(t3, 'quedo de avisarle', aLas(119, 10));
    const q2f = await gen(t3, '', aLas(119, 10.1));
    const q2c = await gen(t3, 'dice que no la conoce', aLas(119, 10.2));
    const q2o = await gen(t3, 'quedo de avisarle', aLas(119, 10.3), { cliente: K2 });
    espera('el primer seguimiento', q1, q1.js.modelo === 'banco-recado' && modoDe(q1) === 'quedo-de-avisarle');
    espera('el segundo seguimiento', q2, frenado(q2) && q2.js.aviso.includes(q1.js.recado.id) && /seguimiento/.test(q2.js.aviso));
    espera('un favor después del seguimiento', q2f, frenado(q2f));
    espera('el cierre después del seguimiento', q2c, q2c.js.modelo === 'banco-recado' && modoDe(q2c) === 'cierre');
    espera('el seguimiento de otro cliente al mismo teléfono', q2o, q2o.js.modelo === 'banco-recado' && modoDe(q2o) === 'quedo-de-avisarle');
    const n3 = await directo(t3, 'quedo de avisarle', aLas(119, 10), true);
    espera('negativa del seguimiento', null, !!n3.x && n3.x.modo === 'quedo-de-avisarle', 'sin el freno no salió otro seguimiento');
    // La función pura, con la fecha que viaja en el aviso.
    const fp = R.frenoPorReferencia({ modo: 'favor', recibidos: [{ id: SERV.find(p => p.modo === 'cierre').id, texto: '', fecha: aLas(120, 9) }] });
    espera('frenoPorReferencia', null, !!fp && fp.aviso.includes('el ' + dm(aLas(120, 9))), JSON.stringify(fp));
    ok(!malF.length, 'el freno por referencia, por el handler: después del cierre nada (ni por el modelo; regenerar el cierre sin mandarlo sí); «ella no contestó» con un recado ya recibido, no se insiste; un seguimiento de «quedó de avisarle» y ya (el cierre sí, y el de otro cliente sí); el aviso dice cuál y cuándo; sin el freno (negativas) las tres series dan otro recado', malF.join(' · '));
  }
  // E9 · sin_noche: de las 19:00 en adelante no sale («¿Cómo va su día?»); de día, sí.
  {
    const sn = SERV.filter(p => p.sin_noche).map(p => p.id);
    if (!sn.length) console.log('  · ninguna plantilla lleva sin_noche: se omite');
    else {
      const noche = [], dia = [];
      for (let i = 0; i < 60; i++) {
        const tel = '83688' + String(10000 + i).slice(-5);
        const cl = clienteDe('PEDRO SALAS GARZA', '01-01-09367-17097' + String(i).padStart(2, '0'), '83411171' + String(i).padStart(2, '0'));
        for (const [h, a] of [[20, noche], [10, dia]]) {
          const r = await pedir(handler, crudoDe({ cliente: cl, clave: '-E9', hoja: { refTel: tel, refNombre: '' }, ahora: aLas(130, h) }), { solo_prompt: true });
          a.push((r.js.recado || {}).id || '');
        }
      }
      ok(!noche.some(id => sn.includes(id)) && dia.some(id => sn.includes(id)) && noche.every(Boolean),
         `sin_noche (${sn.join(', ')}): a las 20:00 no sale en 60 teléfonos; a las 10:00 sí sale (${dia.filter(id => sn.includes(id)).length} de 60)`, noche.filter(id => sn.includes(id)).join(' '));
    }
  }
  // E10 · un día de Angel: 15 recados de favor a 15 referencias de 6 clientes
  // (con y sin nombre, Normal y Corto, de 8:15 a 20:30), cada uno mandado, en
  // 8 días distintos. Ninguna plantilla sale más de dos veces el mismo día (con
  // «lo último que salió» a secas, la misma salía tres veces y otras ninguna).
  {
    const CL = {
      carmen: clienteDe('MA. DEL CARMEN RODRIGUEZ SALAZAR', '01-01-08624-0071901', '8341110001'), joseAngel: clienteDe('HERNANDEZ CASTILLO JOSE ANGEL', '01-01-08624-0071902', '8341110002'),
      yesenia: clienteDe('YESENIA GUADALUPE MARTINEZ OLVERA', '01-01-08624-0071903', '8341110003'), juanManuel: clienteDe('TORRES REYNA JUAN MANUEL', '01-01-08624-0071904', '8341110004'),
      blanca: clienteDe('BLANCA ESTELA DE LA CRUZ PEREZ', '01-01-08624-0071905', '8341110005'), rosa: clienteDe('RAMIREZ ZUÑIGA ROSA ISELA', '01-01-08624-0071906', '8341110006'),
    };
    const CASOS = [
      ['carmen', 'GUADALUPE RODRIGUEZ SALAZAR', '8342060101', 8.25, 'normal'], ['carmen', 'Referencia sin nombre', '8342060102', 8.5, 'normal'],
      ['joseAngel', 'MARTHA ELENA CASTILLO RUIZ', '8342060201', 9.0, 'normal'], ['joseAngel', 'LUIS', '8342060202', 9.4, 'normal'],
      ['yesenia', 'NORMA OLVERA GARCIA', '8342060301', 10.2, 'normal'], ['yesenia', 'Referencia sin nombre', '8342060302', 10.6, 'corto'],
      ['yesenia', 'FRANCISCO JAVIER MARTINEZ', '8342060303', 11.1, 'normal'], ['juanManuel', 'REYNA LOPEZ ALMA DELIA', '8342060401', 12.3, 'normal'],
      ['juanManuel', 'Ricardo Torres', '8342060402', 13.25, 'normal'], ['blanca', 'SANJUANA PEREZ MATA', '8342060501', 14.0, 'normal'],
      ['blanca', 'Referencia sin nombre', '8342060502', 15.15, 'normal'], ['blanca', 'ANA KAREN DE LA CRUZ', '8342060503', 16.5, 'corto'],
      ['rosa', 'ROSALBA ZUÑIGA', '8342060601', 17.33, 'normal'], ['rosa', 'Referencia sin nombre', '8342060602', 19.1, 'normal'],
      ['rosa', 'JUAN PABLO RAMIREZ', '8342060603', 20.5, 'corto'],
    ];
    const malU = [];
    let maxDia = 0;
    for (let dia = 1; dia <= 8; dia++) {
      const st = {}, cuenta = {};
      for (const [ck, refNombre, tel, h, extension] of CASOS) {
        const ahora = aLas(140 + dia, h);
        const r = await pedir(handler, crudoDe({ cliente: CL[ck], clave: '-E10' + ck, hoja: { refTel: tel, refNombre, extension }, ahora, store: st }), { final: true });
        if (r.js.modelo !== 'banco-recado') { malU.push(`día ${dia} ${h}: no salió del banco`); continue; }
        guardar(st, r.js); mandar(st, tel, r.js.final.texto, ahora + 2 * 60e3);
        cuenta[r.js.recado.id] = (cuenta[r.js.recado.id] || 0) + 1;
      }
      const max = Math.max(...Object.values(cuenta));
      maxDia = Math.max(maxDia, max);
      if (max > 2) malU.push(`día ${dia}: ${Object.entries(cuenta).filter(([, n]) => n > 2).map(([id, n]) => `${id} ×${n}`).join(', ')}`);
    }
    ok(!malU.length, `un día de Angel (15 recados de favor a 15 referencias de 6 clientes, 8:15 a 20:30), en 8 días: ninguna plantilla más de dos veces el mismo día (máximo ${maxDia})`, malU.slice(0, 4).join(' · '));
  }
} else if (ENCENDIDO) console.log('  · con --plantillas, la selección por el handler usa las del módulo: se omite (corre sin --plantillas)');
if (ENCENDIDO) {
  // E7 · Con grupos de más de dos (las plantillas finales pueden traer más): al
  // mismo teléfono, vueltas completas sin repetir y sin empezar con la última.
  // Las normales de todos los modos, como si fueran de «favor» (y las del
  // conjunto que se prueba, si es otro).
  const grande = LISTA_OK.filter(p => p.largo === 'normal').map(p => ({ ...p, modo: 'favor' }));
  const tam = grande.filter(p => p.modo === 'favor' && p.largo === 'normal').length;
  // (El historial guarda 20 turnos por teléfono: la serie cabe en él.)
  const nSerie = Math.min(20, tam * 2 + 2);
  const env = await serieDirecta({ lista: grande, n: nSerie, tel: '8349990061' });
  const rep7 = repeticionesAntesDeAgotar(env, grande);
  ok(tam >= 3 && env.length === nSerie && rep7.length === 0, `un grupo de ${tam}: ${env.length} recados al mismo teléfono, vueltas completas sin repetir antes de agotar ni empezar con la última`, rep7.slice(0, 3).join(' · ') + ' · ' + env.map(e => e.id).join(','));
  const vieja7 = repeticionesAntesDeAgotar(await serieDirecta({ lista: grande, n: tam + 2, ignorarHistoria: true, tel: '8349990062' }), grande);
  ok(vieja7.length > 0, 'con ese grupo, la selección vieja (sin mirar lo que recibió) repite y la revisión la caza', vieja7.slice(0, 2).join(' · '));
}

// ── F · LAS PRUEBAS NEGATIVAS ─────────────────────────────────────────
console.log('\nF · pruebas negativas plantadas (tienen que salir en rojo)');
{
  const d = { franja: 'manana', tnRef: 'señorita Andrea', cli: 'la señorita Karla Alvarez', yo: 'Angel Ubaldo', yoPila: 'Angel' };
  // La base de las plantillas plantadas: una de favor normal sin nombre que pase la revisión (con un conjunto ajeno, la primera puede no pasar).
  const base = LISTA_OK.find(p => p.modo === 'favor' && p.largo === 'normal' && !p.requiere_nombre_ref)
    || LISTA.find(p => p.modo === 'favor' && p.largo === 'normal' && !p.requiere_nombre_ref) || LISTA[0];
  const mala = (id, texto) => ({ ...base, id, texto });
  const conCredito = mala('mala-credito', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Le escribo por el crédito de {cli}, que no he podido localizar en estos días por teléfono. Si llega a platicar con usted, le agradecería que le comentara que me busque por este medio cuando pueda. Si no tiene manera, no hay problema. Que tenga {adios}.');
  const conAdmiracion = mala('mala-admiracion', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Estoy buscando a {cli} y en estos días no he logrado comunicarme por teléfono. Si llega a platicar con usted, ¡le agradecería mucho que le comentara que me busque por este medio! Si no tiene manera, no hay problema. Que tenga {adios}.');
  const conHueco = mala('mala-hueco', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Estoy buscando a {cliente} y en estos días no he logrado comunicarme por teléfono. Si llega a platicar con usted, le agradecería que le comentara que me busque por este medio. Si no tiene manera, no hay problema. Que tenga {adios}.');
  const conLlave = mala('mala-llave', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Estoy buscando a {cli y en estos días no he logrado comunicarme por teléfono. Si llega a platicar con usted, le agradecería que le comentara que me busque por este medio. Si no tiene manera, no hay problema. Que tenga {adios}.');
  // v457 r5: Angel no quiere «no hace falta que me responda» (y sí quiere «referencia»).
  const conReferencia = mala('mala-sinrespuesta', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Estoy buscando a {cli} y su número me aparece como referencia. Si llega a platicar con usted, le agradecería que le comentara que me busque por este medio cuando pueda. Si no tiene manera, no hay problema y no hace falta que me responda. Que tenga {adios}.');
  const render = p => { try { return R.renderRecado(p, d); } catch (e) { return 'LANZA ' + e.message; } };
  const v = p => { const t = render(p); return t.startsWith('LANZA') ? [t] : R.verificarRecado(t, d); };
  ok(v(conCredito).some(x => /guardarraíl.*recado/.test(x)), 'una plantilla con «crédito»: verificarRecado (el guardarraíl del recado) la caza', v(conCredito).join(' · '));
  ok(v(conAdmiracion).some(x => /admiración/.test(x)), 'una plantilla con «¡…!»: la caza', v(conAdmiracion).join(' · '));
  ok(v(conHueco).some(x => /hueco/.test(x)) && R.revisarPlantillasRecado([...LISTA, conHueco]).some(x => /mala-hueco: hueco desconocido/.test(x)), 'una plantilla con un hueco que no existe ({cliente}): el render lanza y el formato la caza', v(conHueco).join(' · '));
  ok(v(conLlave).some(x => /hueco suelto/.test(x)) && R.revisarPlantillasRecado([...LISTA, conLlave]).some(x => /mala-llave/.test(x)), 'una plantilla con una llave suelta («{cli y…»): el hueco suelto y el formato la cazan', v(conLlave).join(' · '));
  ok(v(conReferencia).some(x => /no hace falta responder/.test(x)), 'una plantilla con «no hace falta que me responda»: la caza (Angel no lo quiere)', v(conReferencia).join(' · '));
  // v457 r6: la salida tampoco («si no tiene mucho trato, también está bien»).
  const conSalida = mala('mala-salida', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Su número me aparece como referencia de {cli}. Si llega a hablarle, ¿podría decirle que me busque por este mismo número? Si no tiene mucho trato, también está bien. Que tenga {adios}.');
  ok(v(conSalida).some(x => /salida/.test(x)), 'una plantilla con «si no tiene mucho trato, también está bien»: la caza (Angel no la quiere)', v(conSalida).join(' · '));
  const conGenero = mala('mala-genero', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Quise localizarla porque no he podido hablar con {cli} por teléfono en estos días. Si llega a platicar con usted, le agradecería que le comentara que me busque por este medio. Si no tiene manera, no hay problema. Que tenga {adios}.');
  ok(R.revisarPlantillasRecado([...LISTA, conGenero]).some(x => /mala-genero: pronombre de género/.test(x)), 'una plantilla con «localizarla» (el género del cliente): el formato la caza');
  // Lo que prohibía promptRecado y lo que presiona o señala al cliente.
  const conAsunto = mala('mala-asunto', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Tengo un asunto urgente con {cli} y en estos días no he logrado comunicarme por teléfono. Si llega a platicar con usted, le agradecería que le comentara que me busque por este medio. Si no tiene manera, no hay problema. Que tenga {adios}.');
  const conDonde = mala('mala-donde', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Estoy buscando a {cli} y en estos días no he logrado comunicarme por teléfono. ¿Me podría decir dónde vive o dónde trabaja? Si no tiene manera, no hay problema. Que tenga {adios}.');
  const conEsa = mala('mala-esa', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Estoy buscando a {cli} y en estos días no he logrado comunicarme por teléfono. Si llega a platicar con esa persona, le agradecería que le comentara que me busque por este medio. Si no tiene manera, no hay problema. Que tenga {adios}.');
  ok(v(conAsunto).some(x => /asunto/.test(x)) && v(conDonde).some(x => /dónde vive/.test(x)) && v(conEsa).some(x => /esa persona/.test(x)),
     'plantillas con «asunto urgente», «¿dónde vive o dónde trabaja?» y «esa persona» (lo que prohibía promptRecado y la queja de Angel): verificarRecado las caza',
     [conAsunto, conDonde, conEsa].map(p => v(p).join(' · ')).join(' | '));
  // {cli} cortado en una partícula o con una anotación pegada.
  const dDe = { ...d, cli: 'el señor Juan de' }, dNota = { ...d, cli: 'Elidia Alvarez (vive Con Su Mama)' };
  const mDe = R.verificarRecado(R.renderRecado(base, dDe), dDe), mNota = R.verificarRecado(R.renderRecado(base, dNota), dNota);
  ok(mDe.some(x => /partícula/.test(x)) && mNota.some(x => /anotación/.test(x)), '{cli} «el señor Juan de» (cortado en la partícula) y «Elidia Alvarez (vive con su mamá)»: verificarRecado los caza', mDe.join(' · ') + ' | ' + mNota.join(' · '));
  // Un grupo con una sola plantilla sin nombre de la referencia: el formato lo caza.
  const g1 = LISTA.find(p => p.modo === 'cierre' && p.largo === 'corto' && !p.requiere_nombre_ref);
  const unaSola = LISTA.filter(p => !(p.modo === 'cierre' && p.largo === 'corto' && !p.requiere_nombre_ref) || p === g1);
  ok(R.revisarPlantillasRecado(unaSola).some(x => /cierre\/corto: 1 sin nombre/.test(x)), 'un modo y largo con una sola plantilla sin nombre de la referencia (siempre el mismo texto sin nombre): el formato lo caza', R.revisarPlantillasRecado(unaSola).join(' · '));
  // Las cinco, metidas en el conjunto: el render en toda la matriz sale rojo y el servidor no las entrega.
  const conMalas = [...LISTA, conCredito, conAdmiracion, conReferencia];
  ok(revisarRender(conMalas).fallas.some(f => /mala-credito/.test(f)) && revisarRender(conMalas).fallas.some(f => /mala-admiracion/.test(f)), 'metidas en el conjunto, el render de B sale en rojo');
  const g = R.grupoDeRecado({ modo: 'favor', largo: 'normal', d, lista: [conCredito, conAdmiracion, conReferencia, base] });
  ok(g.candidatas.length === 1 && g.candidatas[0].p.id === base.id && g.fallidas.length === 3, 'el servidor prueba la siguiente: de cuatro, entrega la única que pasa y dice por qué fallaron las otras', g.fallidas.join(' | '));
  const ninguna = R.grupoDeRecado({ modo: 'favor', largo: 'normal', d, lista: [conCredito, conAdmiracion] });
  ok(ninguna.candidatas.length === 0, 'si ninguna pasa, no hay recado del banco (cae al modelo)');
  // Dos que arrancan igual DESPUÉS de presentarse, con saludo, cortesía y
  // presentación distintos: tienen que salir rojo. Y dos que solo se presentan
  // igual («Soy {yo}, de Banco Azteca.») no: eso no es «empezar igual».
  const plantada = (id, texto) => ({ ...base, id, requiere_nombre_ref: false, texto });
  const gemelaA = plantada('gemela-a', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Quise saber si usted podría comentarle a {cli} que me busque por este mismo número, porque no he logrado comunicarme en estos días. Si no se puede, también está bien. Que tenga {adios}.');
  const gemelaB = plantada('gemela-b', 'Hola, {saludo}{aRef}. ¿Cómo está? Mi nombre es {yo}, soy de Banco Azteca. Quise saber si usted tiene manera de avisarle a {cli} que me escriba por este mismo número, ya que no he podido hablarle. Y si no tiene manera, no hay problema. Que tenga {adios}.');
  const soloPres = plantada('solo-presentacion', '{Saludo}{aRef}. Soy {yo}, de Banco Azteca. Le dejo este mensaje porque no he tenido forma de comunicarme con {cli} en estos días. Si llega a verle, dígale que me busque por este mismo número; si no, también está bien. Que tenga {adios}.');
  const parDe = (fallas, a, b) => fallas.some(f => /empiezan igual/.test(f) && (f.startsWith(`${a} y ${b} `) || f.startsWith(`${b} y ${a} `)));
  const rg = revisarRender([...LISTA, gemelaA, gemelaB, soloPres]);
  ok(parDe(rg.fallas, 'gemela-a', 'gemela-b'), 'dos plantillas del mismo modo que, tras saludo, cortesía y presentación distintos («Soy…» / «¿Cómo está? Mi nombre es…»), arrancan igual («Quise saber si usted…»): la revisión del arranque las caza',
     rg.fallas.filter(f => /gemela/.test(f) && /empiezan/.test(f)).slice(0, 2).join(' | '));
  ok(!parDe(rg.fallas, 'gemela-a', 'solo-presentacion') && R.arranqueRecado(R.renderRecado(gemelaA, d), [d.yo, d.yoPila]) !== R.arranqueRecado(R.renderRecado(soloPres, d), [d.yo, d.yoPila]),
     'y dos que solo se presentan igual («Soy {yo}, de Banco Azteca.») y siguen distinto no chocan', rg.fallas.filter(f => /solo-presentacion/.test(f) && /empiezan/.test(f)).slice(0, 2).join(' | '));
  // La selección que lo usa: la apertura guardada de los últimos recados (como
  // la escribe el servidor, con los nombres como NOMBRE, y como la escribe el
  // teléfono, tal cual) aparta a la plantilla que arranca igual; una apertura
  // que solo comparte la presentación no aparta a nadie (funciones puras: corre
  // también con el interruptor apagado).
  {
    const dS = { franja: 'manana', tnRef: 'señorita Andrea', cli: 'Elidia Lizbeth Alvarez Sifuentes', yo: 'Angel Ubaldo', yoPila: 'Angel' };
    const yoS = [dS.yo, dS.yoPila], nomS = [dS.cli, dS.tnRef];
    const g = R.grupoDeRecado({ modo: 'favor', largo: 'normal', d: dS, lista: LISTA_OK });
    const mVacia = { secuencia: [], mismoClienteHoy: [], descartadas: [], recientes: [], arranques: [], estado: [], mandadasHoy: [] };
    const elegir = (candidatas, arranques, nombres = nomS) => R.elegirRecado({ candidatas, m: { ...mVacia, arranques }, semilla: 'tel:8340000077', fecha: '2026-10-06', modo: 'favor', largo: 'normal', refCode: 'r', cliCode: 'c', yoNombres: yoS, nombres });
    const filtrada = el => el.diag.filtros.includes('lo último que salió a otra referencia');
    const guardadaTel = t => (variedadConTextoIA({ a: [], c: [] }, t) || { a: [''] }).a[0];
    const guardadaServ = t => { const k = 'iaVar:recado'; const m = R.variedadSinNombresRecado({ [k]: JSON.stringify(variedadConTextoIA({ a: [], c: [] }, t)) }, nomS, yoS); return JSON.parse(m[k]).a[0]; };
    const libre = elegir(g.candidatas, []);
    const x = g.candidatas.find(c => c.p.id === libre.id);
    const conServ = elegir(g.candidatas, [R.arranqueRecado(guardadaServ(x.texto), yoS)]);
    const conTel = elegir(g.candidatas, [R.arranqueRecado(guardadaTel(x.texto), yoS)]);
    ok(g.candidatas.length >= 2 && conServ.id !== libre.id && conTel.id !== libre.id && filtrada(conServ) && filtrada(conTel),
       `la selección: con la apertura de ${libre.id} guardada por el servidor (nombres como NOMBRE) y por el teléfono, sale otra (${conServ.id}, ${conTel.id})`);
    // Una apertura que solo comparte la presentación «Soy {yo}, de Banco Azteca.»:
    // con la regla vieja («soy yo de banco») apartaba a todas las que se presentan así.
    const soloPres = 'Buenos días, señorita NOMBRE. Soy Angel Ubaldo, de Banco Azteca. Esta apertura sigue distinto a todas las del grupo';
    const conSoy = g.candidatas.filter(c => /^[^.]*\.\s+(?:¿[^?]*\?\s+)?Soy Angel(?: Ubaldo)?, de Banco Azteca\./.test(c.texto)).map(c => c.p.id);
    const soloP = elegir(g.candidatas, [R.arranqueRecado(soloPres, yoS)]);
    ok(soloP.id === libre.id && !filtrada(soloP), `y una apertura guardada que solo comparte la presentación («Soy Angel Ubaldo, de Banco Azteca.») no aparta a nadie: sale ${soloP.id} igual (se presentan así ${conSoy.join(', ') || 'ninguna'})`,
       JSON.stringify(soloP.diag.filtros));
    // Con {cli} en las cuatro primeras palabras tras presentarse («Quise
    // localizar a {cli}»), sin los nombres la selección no reconoce la apertura
    // que guarda el servidor (NOMBRE en lugar del cliente); con ellos, sí.
    const conCli = g.candidatas.find(c => /\bnombre\b/.test(R.arranqueRecado(guardadaServ(c.texto), yoS)));
    if (conCli) {
      const otra = g.candidatas.find(c => c !== conCli);
      const aS = R.arranqueRecado(guardadaServ(conCli.texto), yoS);
      const con = elegir([conCli, otra], [aS]), sin = elegir([conCli, otra], [aS], []);
      ok(con.id === otra.p.id && filtrada(con) && !filtrada(sin), `${conCli.p.id} («${aS}» guardada por el servidor): con los nombres la selección la reconoce y sale ${con.id}; sin ellos no la reconocía (prueba negativa)`,
         JSON.stringify({ con: con.id, conF: con.diag.filtros, sinF: sin.diag.filtros }));
    } else console.log('  · ninguna de favor normal lleva al cliente en sus cuatro primeras palabras tras presentarse: se omite la prueba de los nombres');
  }
  // La selección vieja: el orden de la semilla, sin mirar lo que recibió ese teléfono.
  if (ENCENDIDO) {
    // Una vuelta y una más (con un grupo de dos, cuatro recados): la vieja tiene que repetir por fuerza.
    const nV = Math.min(20, Math.max(4, LISTA_OK.filter(p => p.modo === 'favor' && p.largo === 'normal').length + 1));
    const envV = await serieDirecta({ lista: LISTA_OK, n: nV, ignorarHistoria: true });
    const envN = await serieDirecta({ lista: LISTA_OK, n: nV });
    ok(repeticionesAntesDeAgotar(envV, LISTA_OK).length > 0 && repeticionesAntesDeAgotar(envN, LISTA_OK).length === 0,
       'la selección vieja (sin mirar lo que recibió el teléfono) repite antes de agotar y la revisión la caza; la de ahora no', envV.map(e => e.id).join(', ') + ' · ' + envN.map(e => e.id).join(', '));
  }
  // El saludo de la v456 (nombre completo de la referencia) y «a el» sin contraer.
  const v456 = 'Hola, buenos días, Andrea Alvarez Lucas. Mi nombre es Angel Ubaldo y le escribo de Banco Azteca. Estoy tratando de localizar a el señor Juan Perez, su número me aparece como referencia. Si tiene manera de comunicarse con esa persona, le pido de favor que le diga que se comunique conmigo a este número, y si no, no se preocupe, se lo agradecería mucho, que tenga buen día!';
  const mv = R.verificarRecado(v456, { franja: 'manana', tnRef: 'señorita Andrea', cli: 'el señor Juan Perez', yo: 'Angel Ubaldo', yoPila: 'Angel' });
  ok(['admiración', 'a el', 'esa persona', 'despedida'].every(k => mv.some(x => x.includes(k))) && /Lucas/.test(v456), 'el recado de la v456 que Angel reportó: «!», «a el», «esa persona» y la despedida pegada, cazados', mv.join(' · '));
}

// ── G · EL INTERRUPTOR ────────────────────────────────────────────────
console.log('\nG · el interruptor (CONVAU_RECADOS=apagado) y lo que no es recado');
function matrizEn(raiz, env) {
  const r = spawnSync(process.execPath, ['--no-warnings', AQUI, '--matriz', raiz], { env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) return { error: (r.stderr || '').slice(0, 600) };
  return { filas: r.stdout.trim().split('\n').map(l => JSON.parse(l)) };
}
const enc = matrizEn(RAIZ, { CONVAU_RECADOS: '' });
const apa = matrizEn(RAIZ, { CONVAU_RECADOS: 'apagado' });
if (enc.error || apa.error) mal('no se pudo correr la matriz: ' + (enc.error || apa.error));
else {
  // (La memoria escrita conserva la ronda anterior de palancas tal cual vino:
  // solo cuenta lo que produjo esta respuesta.)
  const propioDe = b => { const j = JSON.parse(b); return JSON.stringify([j.palancas, j.recado, j.final && j.final.recado, j.diagnostico && /BANCO DE RECADOS|banco de recados/.test(j.diagnostico)]); };
  ok(apa.filas.every(f => f.modelo !== 'banco-recado' && !/recado-ya:|"aviso"|"id":|true/.test(propioDe(f.body))), `apagado: ningún recado sale del banco, ni deja su estado, ni lo menciona el diagnóstico (${apa.filas.length} casos)`,
     apa.filas.filter(f => f.modelo === 'banco-recado' || /recado-ya:|"aviso"|"id":|true/.test(propioDe(f.body))).map(f => f.id).slice(0, 5).join(' '));
  const conPrompt = apa.filas.filter(f => f.recado && f.v456);
  ok(conPrompt.length >= 10 && conPrompt.every(f => f.body === f.v456), `apagado: el prompt del recado (solo_prompt) es el de armarGestorIA con la entrada tal cual, byte por byte (${conPrompt.length} casos)`, conPrompt.filter(f => f.body !== f.v456).map(f => f.id).join(' '));
  const recEnc = enc.filas.filter(f => f.recado);
  if (!enc.filas.some(f => f.modelo === 'banco-recado')) console.log('  · RECADOS_BANCO está en false en el código: no hay «encendido» que comparar');
  else ok(recEnc.filter(f => f.modelo === 'banco-recado').length >= recEnc.length * 0.7, `encendido: ${recEnc.filter(f => f.modelo === 'banco-recado').length} de ${recEnc.length} recados salen del banco (los demás: sin nombre del gestor, por el modelo)`);
  const distintos = enc.filas.filter((f, i) => !f.recado && f.body !== apa.filas[i].body).map(f => f.id);
  ok(distintos.length === 0, `lo que no es recado (${enc.filas.filter(f => !f.recado).length} casos: el deudor por la ficha y por el número libre) sale igual encendido que apagado, byte por byte`, distintos.join(' '));
  if (sinHistoria) console.log('  · apagado = la versión anterior byte por byte: necesita la historia de git (se corre sin --sin-historia)');
  else {
    let base = '';
    try {
      const agrego = execFileSync('git', ['-C', RAIZ, 'log', '--format=%H', '--diff-filter=A', '--', 'netlify/lib/recados-banco.mjs'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).pop();
      base = agrego ? agrego + '^' : 'HEAD';
      const dir = mkdtempSync(join(tmpdir(), 'v456-'));
      execFileSync('bash', ['-c', `git -C "${RAIZ}" archive "${base}" netlify www | tar -x -C "${dir}"`]);
      const ant = matrizEn(dir, {});
      rmSync(dir, { recursive: true, force: true });
      // (v466 · Contra la versión anterior, con su pago y sin la zona también apagado: CONVAU_REQUERIDO.)
      const apaH = matrizEn(RAIZ, { CONVAU_RECADOS: 'apagado', CONVAU_REQUERIDO: 'apagado' }), encH = matrizEn(RAIZ, { CONVAU_RECADOS: '', CONVAU_REQUERIDO: 'apagado' });
      if (ant.error || apaH.error || encH.error) mal('no se pudo correr la matriz en la versión anterior: ' + (ant.error || apaH.error || encH.error));
      else {
        const dif = apaH.filas.filter((f, i) => f.body !== ant.filas[i].body).map(f => f.id);
        ok(dif.length === 0 && ant.filas.length === apaH.filas.length, `apagado = la versión anterior al banco de recados (${base}) byte por byte en los ${apaH.filas.length} casos`, dif.join(' '));
        const difFuera = encH.filas.filter((f, i) => !f.recado && f.body !== ant.filas[i].body).map(f => f.id);
        ok(difFuera.length === 0, 'encendido, lo que no es recado = la versión anterior byte por byte', difFuera.join(' '));
      }
    } catch (e) { console.log('  · sin historia de git utilizable (' + String(e.message || e).split('\n')[0] + '): se omite apagado = la versión anterior'); }
  }
}

console.log(`\n════ comprobaciones: ${comprobaciones} · PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
