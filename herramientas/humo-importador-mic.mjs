// ═══════════════════════════════════════════════════════════════
// herramientas/humo-importador-mic.mjs — el camino entero, de verdad
//
// POR QUÉ NO BASTA CON `importar-mic.mjs`. Aquel prueba las funciones
// puras. Éste carga `import-clientes.js` DE VERDAD —el módulo que corre
// en el teléfono— con un Firebase de mentira detrás, y hace el recorrido
// completo: llega el archivo en base64, se olfatea, se cruza con la
// cartera, se aplica y se deshace.
//
// Es lo único que caza que una función esté declarada y nunca conectada,
// o que `window._micAplicar` escriba en una ruta equivocada. Ninguna de
// esas dos cosas la ve `node --check`, y las dos se descubrirían en la
// calle.
//
// LO QUE VIGILA, en orden:
//   1 · el archivo se reconoce solo, sin preguntar
//   2 · leer NO escribe nada
//   3 · aplicar escribe SOLO en clientes/<clave>/<uno de los seis>
//   4 · un cliente que ya existe conserva nombre, notas, teléfono,
//       domicilio, pagos e historial
//   5 · aplicar dos veces el mismo archivo no reescribe la segunda
//   6 · deshacer devuelve la cartera exactamente a como estaba
//   7 · si la llave no empata, NO se escribe y se dice con las dos
//       muestras al lado
// ═══════════════════════════════════════════════════════════════
import fs from 'node:fs';

// La cartera real de Angel NO viaja en el repo: trae RFC, CLABE y 533
// referencias personales. Si está a mano se usa; si no, el CI corre el
// mismo camino sobre la cartera de ejemplo, que lleva dentro los mismos
// casos raros a propósito.
const RUTA_REAL = process.env.CARTERA_REAL ||
  [(process.argv[2] || '/tmp/pruebas-mic') + '/cartera-ejemplo.json',
   '/mnt/user-data/uploads/cartera-1226747.json'].find(p => fs.existsSync(p)) || '';

let fallos = 0, ok = 0;
function comprobar(texto, cond, detalle){
  if(cond) ok++;
  else { fallos++; console.log(`  ✗ ${texto}${detalle !== undefined ? ' → ' + JSON.stringify(detalle) : ''}`); }
}

// ── Firebase de mentira ──────────────────────────────────────
// `update()` con rutas absolutas es lo que usa el modo MIC. Se anota
// TODA ruta escrita para poder comprobar después que ninguna sale del
// sitio que le toca.
const escrituras = [];
let DB = {};

function claveNueva(){ return 'gen' + (claveNueva.n = (claveNueva.n || 0) + 1); }

let ZONAS = {};
function aplicarRuta(ruta, valor){
  escrituras.push({ruta, valor});
  const partes = ruta.split('/');
  if(partes[0] === 'zonas'){
    if(valor === null) delete ZONAS[partes[1]]; else ZONAS[partes[1]] = valor;
    return;
  }
  if(partes[0] !== 'clientes') throw new Error('ruta fuera de clientes y zonas: ' + ruta);
  const k = partes[1];
  if(partes.length === 2){
    if(valor === null) delete DB[k]; else DB[k] = valor;
    return;
  }
  if(!DB[k]) DB[k] = {};
  if(valor === null) delete DB[k][partes[2]];
  else DB[k][partes[2]] = valor;
}

const almacen = new Map();
globalThis.localStorage = {
  getItem: k => (almacen.has(k) ? almacen.get(k) : null),
  setItem: (k, v) => almacen.set(k, String(v)),
  removeItem: k => almacen.delete(k),
};
globalThis.window = {
  localStorage: globalThis.localStorage,
  db: {},
  ref: (_db, ruta) => ({ruta: ruta || ''}),
  push: () => ({key: claveNueva()}),
  update: async (refObj, datos) => {
    if(refObj.ruta) throw new Error('el modo MIC escribe con rutas absolutas, no con ref a un hijo');
    for(const [ruta, valor] of Object.entries(datos)) aplicarRuta(ruta, valor);
  },
  getList: () => Object.entries(DB).map(([k, v]) => ({...v, _k: k})),
  getZonas: () => Object.values(ZONAS),
  _traza: () => {},
};
globalThis.XLSX = undefined;

const mod = await import('../www/import-clientes.js');
comprobar('el módulo carga y conecta el modo MIC',
  typeof window._micEstado === 'function' && typeof window._micAplicar === 'function' &&
  typeof window._micDeshacer === 'function' && typeof window._impArchivoRecibido === 'function');

if(!fs.existsSync(RUTA_REAL)){
  console.log(`\nSALTADO: no está ${RUTA_REAL}.`);
  resumen();
}

const crudo = fs.readFileSync(RUTA_REAL, 'utf8');
const orig = JSON.parse(crudo).clientes;
const N = Math.min(150, Math.max(3, orig.length - 5));
const b64 = Buffer.from(crudo, 'utf8').toString('base64');

// ── Cartera de partida: 150 de los 207, con trabajo del gestor encima ──
const INTOCABLE = {
  nombre: 'NOMBRE CORREGIDO CAMINANDO',
  telefono: '8341112233',
  domicilio: 'CALLE REAL 5, PUERTA VERDE',
  notas: 'Trabaja en el mercado. Buscar después de las 6.',
  zona: 'Centro',
  tipo: 'convenio',
  pagosRealizados: 3,
  cuotaSemanal: 261,
  numeroPagos: 14,
};
function carteraDePartida(transformarLlave){
  DB = {};
  orig.slice(0, N).forEach((c, i) => {
    DB['k' + i] = {...INTOCABLE, numCliente: transformarLlave(c.numCliente),
                   historialPagos: [{fecha: '1/9/2026', monto: 200}]};
  });
}

// ── 1 y 2 · reconocer sin preguntar, y leer sin escribir ─────
carteraDePartida(n => n.replace('#', ''));
escrituras.length = 0;
let r = await window._impArchivoRecibido(b64, 'cartera-1226747.json', '');
comprobar('reconoce el archivo solo', r.ok, r);
comprobar('leer no escribe absolutamente nada', escrituras.length === 0, escrituras.length);

let est = window._micEstado();
comprobar('empatan los que están en la cartera', est.empate.empataron === N, est.empate);
comprobar('y los que no están no se cuelan como empatados', est.empate.total === orig.length, est.empate.total);
comprobar('crear clientes viene encendido (se pidió así)', est.crearNuevos === true);
comprobar('se van a actualizar los que ya están', est.resumen.seActualizan === N, est.resumen);
comprobar('y hay altas que hacer', est.resumen.seCrean > 0, est.resumen);

// A partir de aquí se apagan las altas A PROPÓSITO: este tramo comprueba
// el camino de SOLO ACTUALIZAR, y con altas de por medio no se podría
// distinguir una escritura de más en un cliente viejo de una creación
// legítima. Las altas tienen su propio tramo más abajo.
window._micSetCrearNuevos(false);
est = window._micEstado();
comprobar('apagando el interruptor no se crea ninguno', est.resumen.seCrean === 0, est.resumen);

// ── 3 · aplicar escribe solo donde debe ──────────────────────
const antesDeAplicar = JSON.parse(JSON.stringify(DB));
escrituras.length = 0;
r = await window._micAplicar();
comprobar('aplicar sale bien', r.ok, r);

const PERMITIDOS = new Set(['pagoRequerido','pagoSugerido','diasAtraso','fechaUltAbono','importeUltAbono','pagoFecha']);
const rutasMalas = escrituras.filter(e => {
  const p = e.ruta.split('/');
  if(p[0] === 'zonas' && p.length === 2) return false;   // alta en el catálogo
  if(p[0] !== 'clientes') return true;
  if(p.length === 2) return true;      // en este tramo NO debe crearse ninguno
  return p.length !== 3 || !PERMITIDOS.has(p[2]);
});
comprobar('sobre clientes que ya existen solo se escribe uno de los seis campos',
  rutasMalas.length === 0, rutasMalas.slice(0, 2).map(x => x.ruta));
comprobar('escribe en tandas, no de una en una',
  escrituras.length > N, escrituras.length);

// ── 4 · el trabajo del gestor sigue intacto ──────────────────
let intactos = true, roto = null;
for(const [k, c] of Object.entries(DB)){
  if(!/^k\d+$/.test(k)) continue;      // los creados no llevan trabajo previo
  for(const campo of Object.keys(INTOCABLE)){
    if(JSON.stringify(c[campo]) !== JSON.stringify(INTOCABLE[campo])){ intactos = false; roto = {k, campo, valor:c[campo]}; }
  }
  if(!c.historialPagos || c.historialPagos.length !== 1) { intactos = false; roto = {k, campo:'historialPagos'}; }
}
comprobar('nombre, notas, teléfono, domicilio, zona, tipo, pagos e historial siguen igual', intactos, roto);
comprobar('y las cifras del banco sí llegaron',
  Object.values(DB).filter(c => c.pagoRequerido != null).length >= N - 5,
  Object.values(DB).filter(c => c.pagoRequerido != null).length);
comprobar('pagoFecha es la fecha del dato, no la de hoy',
  Object.values(DB).every(c => !c.pagoFecha || c.pagoFecha < '2026-09-09'),
  Object.values(DB).map(c => c.pagoFecha).filter(Boolean).slice(0, 3));

// ── 5 · aplicar dos veces no reescribe ───────────────────────
escrituras.length = 0;
r = await window._impArchivoRecibido(b64, 'cartera-1226747.json', '');
est = window._micEstado();
comprobar('la segunda vez no hay nada que actualizar', est.resumen.seActualizan === 0, est.resumen);
comprobar('y salen como «ya estaban igual»', est.resumen.sinCambio >= N, est.resumen);
comprobar('releer sigue sin escribir', escrituras.length === 0, escrituras.length);
window._micSetCrearNuevos(false);
window._micCancelar();

// ── 6 · deshacer devuelve todo a como estaba ─────────────────
r = await window._micDeshacer();
comprobar('deshacer sale bien', r.ok, r);
comprobar('la cartera queda EXACTAMENTE como antes de aplicar',
  JSON.stringify(DB) === JSON.stringify(antesDeAplicar),
  Object.entries(DB).find(([k, v]) => JSON.stringify(v) !== JSON.stringify(antesDeAplicar[k])));
comprobar('y el recibo se consume: no se puede deshacer dos veces',
  !(window._micEstado() && window._micEstado().recibo));

// ── altas de clientes Y de zonas ─────────────────────────────
carteraDePartida(n => n.replace('#', ''));
ZONAS = {z1:'Centro'};                 // el catálogo ya tiene una
escrituras.length = 0;                 // el orden se mide DENTRO de este tramo
await window._impArchivoRecibido(b64, 'cartera.json', '');
window._micSetCrearNuevos(true);
est = window._micEstado();
comprobar('hay altas de clientes', est.resumen.seCrean > 0, est.resumen);
comprobar('y se calculan las zonas que faltan ANTES de escribir',
  (est.zonasNuevas || []).length > 0, est.zonasNuevas);
comprobar('«(Sin zona)» no entra al catálogo como si fuera un sitio',
  !(est.zonasNuevas || []).some(z => /sin\s+zona/i.test(z)), est.zonasNuevas);
comprobar('ninguna zona nueva repite una que ya está en el catálogo',
  !(est.zonasNuevas || []).some(z => z.toLowerCase() === 'centro'), est.zonasNuevas);
comprobar('ni se repite consigo misma',
  new Set(est.zonasNuevas).size === (est.zonasNuevas || []).length);
const zonasEsperadas = (est.zonasNuevas || []).slice();
const zonasAntes = Object.keys(ZONAS).length;
const antesDeCrear = Object.keys(DB).length;
r = await window._micAplicar();
comprobar('las altas entran', Object.keys(DB).length > antesDeCrear, Object.keys(DB).length - antesDeCrear);
const creados = Object.values(DB).filter(c => c.creadoEn);
comprobar('los creados entran como ruta', creados.every(c => c.tipo === 'ruta'));
comprobar('y con la llave en la forma de la cartera, sin almohadilla',
  creados.every(c => !String(c.numCliente).startsWith('#')),
  creados.slice(0, 2).map(c => c.numCliente));
comprobar('ninguno de los flacos se creó',
  creados.every(c => c.diaPago || c.domicilio || (c.telefono && c.telefono !== '0000000000')));

// ── LAS ZONAS ──
comprobar('las zonas se dieron de alta en el catálogo',
  Object.keys(ZONAS).length === zonasAntes + zonasEsperadas.length,
  {antes:zonasAntes, ahora:Object.keys(ZONAS).length, esperadas:zonasEsperadas.length});
comprobar('cada cliente creado con zona la tiene en el catálogo',
  creados.filter(c => c.zona).every(c => Object.values(ZONAS).includes(c.zona)),
  creados.filter(c => c.zona && !Object.values(ZONAS).includes(c.zona)).slice(0,2).map(c=>c.zona));
comprobar('las zonas se escriben DESPUÉS de los clientes',
  escrituras.findIndex(e => e.ruta.startsWith('zonas/')) >
  escrituras.findLastIndex(e => e.ruta.startsWith('clientes/')));

// ── LAS COORDENADAS ──
const conCoord = creados.filter(c => c.domLat != null && c.domLng != null);
comprobar('los creados traen las coordenadas del banco', conCoord.length > 0, conCoord.length);
comprobar('y son puntos de Ciudad Victoria, no un cero disfrazado',
  conCoord.every(c => c.domLat > 20 && c.domLat < 27 && c.domLng < -97 && c.domLng > -101),
  conCoord.slice(0,2).map(c => [c.domLat, c.domLng]));
comprobar('el que no trae coordenada se queda en null, no en 0',
  creados.every(c => c.domLat === null || c.domLat !== 0));

r = await window._micDeshacer();
comprobar('deshacer borra las altas', Object.keys(DB).length === antesDeCrear, Object.keys(DB).length);
comprobar('y retira del catálogo solo las zonas que puso esta importación',
  Object.keys(ZONAS).length === zonasAntes && Object.values(ZONAS).includes('Centro'),
  Object.values(ZONAS));

// ── 7 · la llave que no empata ───────────────────────────────
DB = {};
orig.slice(0, 10).forEach((c, i) => { DB['x' + i] = {numCliente: 'OTRA-NUMERACION-' + i, nombre: c.nombre}; });
escrituras.length = 0;
r = await window._impArchivoRecibido(b64, 'cartera.json', '');
comprobar('si la llave no empata, NO sigue adelante', r.ok === false, r);
comprobar('y el aviso enseña las dos muestras para verlo',
  /archivo dice/.test(r.mensaje) && /cartera/.test(r.mensaje), r.mensaje);
comprobar('y no escribió nada', escrituras.length === 0);

resumen();

function resumen(){
  console.log('');
  if(fallos){ console.log(`✗ humo-importador-mic: ${fallos} problema(s) de ${ok + fallos}.`); process.exit(1); }
  console.log(`✓ humo-importador-mic: ${ok} comprobaciones, el camino entero pasa.`);
  process.exit(0);
}
