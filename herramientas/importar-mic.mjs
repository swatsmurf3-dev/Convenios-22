// ═══════════════════════════════════════════════════════════════
// herramientas/importar-mic.mjs — El extractor del respaldo, comprobado
//
// Prueba `www/import-mic.js` contra una base SQLite con la FORMA del
// respaldo del handheld (la genera pruebas/generar-mic.py con el propio
// SQLite), más pruebas de mesa para lo que no necesita archivo.
//
// Cada sección corresponde a un fallo que sí puede ocurrir con la
// cartera real y que NO levanta ninguna excepción — se ve como un dato
// equivocado:
//
//   A · la llave se arma exacta y con relleno de ceros
//   B · varios créditos por cliente: qué se suma y qué no
//   C · el atraso sale del crédito más atrasado, no del último
//   D · el último abono viaja con su importe, nunca la fecha sola
//   E · texto sucio en origen: ñ, escapes, `undef`
//   F · fechas: formatos, el 1901 que significa «nunca», y nada de
//       `new Date()` que se equivoca de día en el filo
//   G · renglones flacos y duplicados por folioCU
//   H · fusión: qué se actualiza, qué es nuevo, qué va a revisar
//   I · no sobrescribir: el nombre y las notas de la cartera se quedan
//   J · pagoFecha es la fecha del DATO, no la de hoy
//   K · reconocimiento: una columna que cambia de nombre se DICE
//   L · las referencias personales no se leen (CONDUSEF)
// ═══════════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { abrirSQLite } from '../www/lector-sqlite.js';
import {
  reconocerMIC, extraerMIC, fusionarMIC, extraerCarteraJSON,
  planDeEscritura, planDeDeshacer, formatoLlave, aplicarFormatoLlave, olfatear,
  fechaISO, diasEntre, armarNumCliente, limpiarTexto, diaPagoDesdeCodigo,
  MIC_PROHIBIDAS,
} from '../www/import-mic.js';

const RAIZ = process.argv[2] || '/home/claude/pruebas';
const BASE = path.join(RAIZ, 'bases', 'mic.db');

let fallos = 0, ok = 0;
function comprobar(seccion, texto, cond, detalle){
  if(cond){ ok++; }
  else { fallos++; console.log(`  ✗ [${seccion}] ${texto}${detalle !== undefined ? ' → ' + JSON.stringify(detalle) : ''}`); }
}

// ── A · la llave ─────────────────────────────────────────────
comprobar('A', 'llave con relleno de ceros',
  armarNumCliente(1, 1, 9305, 1774743) === '#01-01-09305-1774743',
  armarNumCliente(1, 1, 9305, 1774743));
comprobar('A', 'sucursal y folio cortos se rellenan',
  armarNumCliente(1, 1, 259, 7352) === '#01-01-00259-0007352',
  armarNumCliente(1, 1, 259, 7352));
comprobar('A', 'falta un tramo → null, no una llave a medias',
  armarNumCliente(1, null, 259, 7352) === null);

// ── F · fechas ───────────────────────────────────────────────
comprobar('F', 'AAAA-MM-DD con hora', fechaISO('2026-09-08 18:23:00') === '2026-09-08');
comprobar('F', 'DD/MM/AAAA',          fechaISO('08/09/2026') === '2026-09-08');
comprobar('F', 'el 1901 es «nunca»',  fechaISO('1901-01-01') === null, fechaISO('1901-01-01'));
comprobar('F', 'vacío es null',       fechaISO('') === null && fechaISO(null) === null);
comprobar('F', 'basura es null',      fechaISO('no es fecha') === null);
comprobar('F', 'días entre fechas',   diasEntre('2026-08-30', '2026-09-08') === 9, diasEntre('2026-08-30','2026-09-08'));
comprobar('F', 'cruce de mes en UTC−6', diasEntre('2026-02-28', '2026-03-01') === 1);
// El filo: si esto usara new Date('AAAA-MM-DD') local, saldría 0 o 2.
comprobar('F', 'un día es un día',    diasEntre('2026-09-08', '2026-09-09') === 1);

// ── E · texto sucio ──────────────────────────────────────────
comprobar('E', 'ñ entre mayúsculas', limpiarTexto('ZUnIGA MARTINEZ') === 'ZUÑIGA MARTINEZ', limpiarTexto('ZUnIGA MARTINEZ'));
comprobar('E', 'no toca minúsculas normales', limpiarTexto('Ana Nieto') === 'Ana Nieto');
comprobar('E', 'escapes u00E9', limpiarTexto('JOSu00E9 LOPEZ') === 'JOSé LOPEZ', limpiarTexto('JOSu00E9 LOPEZ'));
comprobar('E', 'undef fuera', limpiarTexto('CALLE 5 undef COL CENTRO') === 'CALLE 5 COL CENTRO', limpiarTexto('CALLE 5 undef COL CENTRO'));
comprobar('E', 'no inventa acentos', limpiarTexto('JOSE MARIA') === 'JOSE MARIA');

// ── día de pago ──────────────────────────────────────────────
comprobar('F', 'fiDiaPago arranca en domingo',
  diaPagoDesdeCodigo(1) === 'Domingo' && diaPagoDesdeCodigo(2) === 'Lunes' && diaPagoDesdeCodigo(7) === 'Sábado',
  [diaPagoDesdeCodigo(1), diaPagoDesdeCodigo(7)]);
comprobar('F', 'código fuera de rango no inventa día', diaPagoDesdeCodigo(0) === '' && diaPagoDesdeCodigo(9) === '');

// ── El archivo ───────────────────────────────────────────────
if(!fs.existsSync(BASE)){
  console.log(`\nSALTADO: no existe ${BASE} (se genera con pruebas/generar-mic.py).`);
  resumen();
}

const db = abrirSQLite(new Uint8Array(fs.readFileSync(BASE)));

// ── K · reconocimiento ───────────────────────────────────────
const rec = reconocerMIC(db);
comprobar('K', 'reconoce las dos tablas', rec.ok, {faltan:rec.faltan, cols:rec.columnasFaltan});
comprobar('K', 'nombra la tabla de clientes', rec.halladas.cliente === 'ListaClientes', rec.halladas);
comprobar('K', 'nombra la tabla de créditos', !!rec.halladas.credito, rec.halladas);

// ── L · CONDUSEF ─────────────────────────────────────────────
comprobar('L', 'la tabla de referencias está en el archivo (si no, la prueba no prueba nada)',
  db.tablas().some(t => MIC_PROHIBIDAS.includes(t)));
comprobar('L', 'y el reconocimiento la declara ignorada', rec.ignoradas.length > 0, rec.ignoradas);

const res = extraerMIC(db);
comprobar('K', 'la extracción sale adelante', res.ok);
const porNum = new Map(res.clientes.map(c => [c.numCliente, c]));

// ── B · varios créditos ──────────────────────────────────────
// UNO: un solo crédito, req 500, sug 300.
const uno = porNum.get('#01-01-09305-0000001');
comprobar('B', 'un crédito: requerido tal cual', uno && uno.pagoRequerido === 500, uno);
comprobar('B', 'un crédito: sugerido tal cual', uno && uno.pagoSugerido === 300, uno && uno.pagoSugerido);

// TRES: 3 créditos, req 100+200+300, sugerido solo en dos de ellos.
const tres = porNum.get('#01-01-09305-0000002');
comprobar('B', 'tres créditos: el requerido se suma', tres && tres.pagoRequerido === 600, tres && tres.pagoRequerido);
comprobar('B', 'sugerido incompleto → no se suma a medias', tres && tres.pagoSugerido === null, tres && tres.pagoSugerido);
comprobar('B', 'se anota cuántos créditos son', tres && tres.creditos === 3, tres && tres.creditos);

// ── C · el atraso sale del más atrasado ──────────────────────
// fechaDato 2026-09-08. Créditos con primera recuperación atrasada
// 2026-08-21 (18 días) y 2026-08-28 (11 días). El bueno es 18.
comprobar('C', 'atraso del crédito MÁS atrasado, no del último',
  tres && tres.diasAtraso === 18, tres && tres.diasAtraso);

// ── D · el último abono con su importe ───────────────────────
comprobar('D', 'el abono más reciente de todos los créditos',
  tres && tres.fechaUltAbono === '2026-09-05', tres && tres.fechaUltAbono);
comprobar('D', 'y su importe, el de ESE abono',
  tres && tres.importeUltAbono === 299, tres && tres.importeUltAbono);
const sinAbono = porNum.get('#01-01-09305-0000004');
comprobar('D', 'sin abono: fecha e importe van juntos en null',
  sinAbono && sinAbono.fechaUltAbono === null && sinAbono.importeUltAbono === null, sinAbono);

// ── G · flacos y duplicados ──────────────────────────────────
comprobar('G', 'el renglón sin crédito se aparta, no se crea',
  res.flacos.length === 1 && res.flacos[0].numCliente === '#01-01-09305-0000005',
  res.flacos);
comprobar('G', 'el flaco no aparece entre los clientes', !porNum.has('#01-01-09305-0000005'));
comprobar('G', 'el duplicado se pliega en uno',
  res.clientes.filter(c => c.numCliente === '#01-01-09305-0000003').length === 1);
const dup = porNum.get('#01-01-09305-0000003');
comprobar('G', 'del duplicado gana la ficha completa, no la última leída',
  dup && dup.nombre === 'GERMAN RUVALCABA HERNANDEZ', dup && dup.nombre);

// ── E · el nombre sale limpio del archivo ────────────────────
comprobar('E', 'la ñ se repara al extraer',
  uno && uno.nombre === 'ZUÑIGA MARTINEZ JORGE', uno && uno.nombre);

// ── H · fusión ───────────────────────────────────────────────
const cartera = [
  // Ya existe y sus cifras cambian.
  {_key:'k1', numCliente:'#01-01-09305-0000001', nombre:'Jorge Zúñiga Martínez (corregido a mano)',
   notas:'Trabaja en el mercado, buscar después de las 6', telefono:'8341234567', tipo:'convenio',
   pagoRequerido:400, pagoFecha:'2026-09-01'},
  // Ya existe y sus cifras son las mismas.
  {_key:'k2', numCliente:'#01-01-09305-0000002', nombre:'German',
   pagoRequerido:600, pagoSugerido:null, diasAtraso:18, fechaUltAbono:'2026-09-05',
   importeUltAbono:299, pagoFecha:'2026-09-08'},
  // Nombre parecido pero número distinto: ambiguo.
  {_key:'k3', numCliente:'#01-01-00259-0009999', nombre:'ARACELI MARTINEZ SOLIS'},
];
const fus = fusionarMIC(res.clientes, cartera);

comprobar('H', 'el que cambió va a actualizar',
  fus.actualizar.some(a => a.numCliente === '#01-01-09305-0000001'), fus.actualizar.map(a=>a.numCliente));
comprobar('H', 'el que no cambió no se reescribe',
  fus.sinCambio.some(s => s.numCliente === '#01-01-09305-0000002'), fus.sinCambio);
comprobar('H', 'el de nombre parecido va a revisar, no se crea',
  fus.revisar.some(r => r.parecidoNum === '#01-01-00259-0009999'), fus.revisar);
comprobar('H', 'el desconocido entra como nuevo',
  fus.nuevos.some(n => n.numCliente === '#01-01-09305-0000003'), fus.nuevos.map(n=>n.numCliente));
// "GERMAN" (6 letras) no puede parecerse a "GERMAN RUVALCABA HERNANDEZ": por
// debajo del mínimo, un nombre corto casaría con media cartera.
comprobar('H', 'un nombre corto de la cartera no arrastra a revisar',
  !fus.revisar.some(r => r.numCliente === '#01-01-09305-0000003'), fus.revisar.map(r=>r.numCliente));
comprobar('H', 'ningún cliente cae en dos montones a la vez',
  new Set([...fus.actualizar, ...fus.nuevos, ...fus.revisar, ...fus.sinCambio].map(x=>x.numCliente)).size
    === fus.actualizar.length + fus.nuevos.length + fus.revisar.length + fus.sinCambio.length);
comprobar('H', 'con crearNuevos apagado, el desconocido va a revisar',
  fusionarMIC(res.clientes, cartera, {crearNuevos:false}).nuevos.length === 0);

// ── I · no sobrescribir ──────────────────────────────────────
const cambio = fus.actualizar.find(a => a.numCliente === '#01-01-09305-0000001');
comprobar('I', 'se conserva el nombre de la cartera',
  cambio && cambio.nombre === 'Jorge Zúñiga Martínez (corregido a mano)', cambio && cambio.nombre);
comprobar('I', 'el nombre del banco viaja aparte, para verlo',
  cambio && cambio.nombreBanco === 'ZUÑIGA MARTINEZ JORGE', cambio && cambio.nombreBanco);
const CAMPOS_PERMITIDOS = new Set(['pagoRequerido','pagoSugerido','diasAtraso','fechaUltAbono','importeUltAbono','pagoFecha']);
const escritos = new Set();
for(const a of fus.actualizar) Object.keys(a.datos).forEach(k => escritos.add(k));
comprobar('I', 'no escribe ni un campo fuera de los seis del banco',
  [...escritos].every(k => CAMPOS_PERMITIDOS.has(k)), [...escritos]);
comprobar('I', 'no toca notas, teléfono, tipo ni nombre',
  ['notas','telefono','tipo','nombre','domicilio','pagosRealizados','historialPagos','zona']
    .every(k => !escritos.has(k)));

// ── J · pagoFecha es la del dato ─────────────────────────────
const hoy = new Date();
const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${String(hoy.getDate()).padStart(2,'0')}`;
comprobar('J', 'pagoFecha = fecha del archivo, no la de hoy',
  cambio && cambio.datos.pagoFecha === '2026-09-08', cambio && cambio.datos.pagoFecha);
comprobar('J', 'y por tanto no coincide con hoy (si coincidiera, la prueba no vale)',
  hoyISO !== '2026-09-08' ? cambio.datos.pagoFecha !== hoyISO : true);

// ── K · una columna que cambia de nombre se dice ─────────────
{
  const roto = path.join(RAIZ, 'bases', 'mic-columna-cambiada.db');
  if(fs.existsSync(roto)){
    const d2 = abrirSQLite(new Uint8Array(fs.readFileSync(roto)));
    const r2 = reconocerMIC(d2);
    comprobar('K', 'con fnPagoReq renombrado, el reconocimiento FALLA', !r2.ok);
    comprobar('K', 'y dice cuál es la columna que no encontró',
      (r2.columnasFaltan.join(' ') + r2.faltan.join(' ')).toLowerCase().includes('pagoreq'),
      {faltan:r2.faltan, cols:r2.columnasFaltan});
    const e2 = extraerMIC(d2);
    comprobar('K', 'y la extracción no devuelve 207 clientes en ceros',
      e2.ok === false && e2.clientes.length === 0, {ok:e2.ok, n:e2.clientes.length});
  }
}

// ═══════════════════════════════════════════════════════════════
// M · OLFATEO — el nombre del archivo es una opinión, los bytes un hecho
// ═══════════════════════════════════════════════════════════════
const b64 = t => Buffer.from(t, 'utf8').toString('base64');
{
  const sqliteCrudo = b64('SQLite format 3\u0000resto');
  comprobar('M', 'un SQLite directo se reconoce', olfatear(sqliteCrudo).formato === 'sqlite', olfatear(sqliteCrudo));
  comprobar('M', 'y se marca que NO va doble', olfatear(sqliteCrudo).doble === false);

  const txtDelMic = b64(b64('SQLite format 3\u0000resto'));
  comprobar('M', 'el .txt del MIC (base64 de un SQLite) se reconoce',
    olfatear(txtDelMic).formato === 'sqlite', olfatear(txtDelMic));
  comprobar('M', 'y se marca que va doble', olfatear(txtDelMic).doble === true);

  comprobar('M', 'un JSON se reconoce', olfatear(b64('{"clientes":[]}')).formato === 'cartera-json');
  comprobar('M', 'una lista suelta también', olfatear(b64('[{"a":1}]')).formato === 'cartera-json');
  comprobar('M', 'lo que no se reconoce lo DICE, no se lo traga',
    olfatear(b64('hola que tal')).formato === null && !!olfatear(b64('hola que tal')).razon);
  comprobar('M', 'vacío no revienta', olfatear('').formato === null);
}

// ═══════════════════════════════════════════════════════════════
// N · LA CARTERA REAL — 207 clientes del 8-sep-2026
//
// Todo lo de abajo salió de mirar el archivo, no el formato. Si estas
// pruebas no están, cada una de las cinco vuelve como un dato malo en
// una ficha.
// ═══════════════════════════════════════════════════════════════
const RUTA_REAL = process.env.CARTERA_REAL || '/mnt/user-data/uploads/cartera-1226747.json';
if(fs.existsSync(RUTA_REAL)){
  const crudo = fs.readFileSync(RUTA_REAL, 'utf8');
  const rj = extraerCarteraJSON(crudo);
  comprobar('N', 'lee la cartera real', rj.ok && rj.clientes.length === 207, rj.clientes.length);

  const orig = JSON.parse(crudo).clientes;

  // El requerido en 0 no se escribe: no distingue "pagó" de "dato incompleto".
  const cero = rj.clientes.filter(c => c.ceroSinRespaldo);
  comprobar('N', 'el pago requerido en $0 se deja vacío, no se escribe',
    cero.length === 1 && cero[0].pagoRequerido === null, cero.map(c=>c.nombre));

  // Un abono de $0 no es un abono.
  const falsos = rj.clientes.filter(c => c.fechaUltAbono && !c.abonoReal);
  comprobar('N', 'fecha de abono con importe 0 no cuenta como pago', falsos.length === 3, falsos.length);

  // Los cinco renglones flacos traen cifra pero no ficha.
  const flacos = rj.clientes.filter(c => c.fichaIncompleta);
  comprobar('N', 'los cinco flacos se detectan', flacos.length === 5, flacos.length);
  comprobar('N', 'y SÍ traen pago requerido (por eso no se descartan)',
    flacos.filter(c => c.pagoRequerido != null).length === 4, flacos.map(c=>c.pagoRequerido));

  // Sugerido menor que requerido: se marca, no se corrige.
  comprobar('N', 'los tres sugeridos menores se marcan',
    rj.clientes.filter(c => c.sugeridoMenor).length === 3);

  // Los días NO se inventan multiplicando semanas por siete.
  comprobar('N', 'de este formato no salen días de atraso',
    rj.clientes.every(c => c.diasAtraso === null));
  comprobar('N', 'pero las semanas se conservan tal cual',
    rj.clientes.filter(c => c.semanasAtraso != null).length === 202,
    rj.clientes.filter(c => c.semanasAtraso != null).length);

  // fechaDato es POR CLIENTE: siete cortes distintos en una sola descarga.
  const cortes = new Set(rj.clientes.map(c => c.fechaDato));
  comprobar('N', 'la fecha del dato es de cada cliente, no del archivo',
    cortes.size === 7, cortes.size);

  // ── La llave, que es lo que decide si hay proyecto ──
  const conAlmohadilla = orig.map((c,i) => ({_key:'k'+i, numCliente:c.numCliente, nombre:c.nombre}));
  const sinAlmohadilla = orig.map((c,i) => ({_key:'k'+i, numCliente:c.numCliente.replace('#',''), nombre:c.nombre}));
  const sinCeros = orig.map((c,i) => ({_key:'k'+i, nombre:c.nombre,
    numCliente:c.numCliente.replace('#','').split('-').map(t=>t.replace(/^0+/,'')||'0').join('-')}));

  comprobar('N', 'empata los 207 con la llave igual',
    fusionarMIC(rj.clientes, conAlmohadilla).empate.exacto === 207);
  comprobar('N', 'empata los 207 aunque la app guarde sin almohadilla',
    fusionarMIC(rj.clientes, sinAlmohadilla).empate.digitos === 207);
  comprobar('N', 'sin ceros de relleno empata por folio, menos los de folio corto',
    fusionarMIC(rj.clientes, sinCeros).empate.folio === 201,
    fusionarMIC(rj.clientes, sinCeros).empate.folio);
  comprobar('N', 'y los seis de folio corto NO se emparejan a lo loco',
    fusionarMIC(rj.clientes, sinCeros).revisar.length === 6);

  // ── El aislamiento de la cartera ──
  const carteraViva = orig.slice(0,150).map((c,i) => ({
    _key:'k'+i, numCliente:c.numCliente.replace('#',''), nombre:'NOMBRE CORREGIDO A MANO',
    telefono:'8341112233', notas:'nota escrita caminando', domicilio:'DOMICILIO CORREGIDO',
    tipo:'convenio', pagosRealizados:3, historialPagos:[{fecha:'1/9/2026',monto:200}], zona:'Centro',
  }));
  const fusReal = fusionarMIC(rj.clientes, carteraViva);
  const fmt = formatoLlave(carteraViva);
  const planReal = planDeEscritura(fusReal, {formatoLlave: fmt});

  const PERMITIDOS = new Set(['pagoRequerido','pagoSugerido','diasAtraso','fechaUltAbono','importeUltAbono','pagoFecha']);
  const tocados = new Set();
  planReal.actualizaciones.forEach(a => Object.keys(a.datos).forEach(k => tocados.add(k)));
  comprobar('N', 'sobre 150 clientes reales no toca ni un campo de más',
    [...tocados].every(k => PERMITIDOS.has(k)), [...tocados]);
  comprobar('N', 'los 150 que ya están se actualizan', planReal.resumen.seActualizan === 150, planReal.resumen);
  comprobar('N', 'los flacos que no están NO se crean',
    planReal.creaciones.every(c => c.diaPago || c.domicilio || (c.telefono && c.telefono !== '0000000000')));

  // ── El formato de la llave lo manda la cartera ──
  comprobar('N', 'detecta que la cartera va sin almohadilla', fmt.almohadilla === false, fmt);
  comprobar('N', 'y crea los nuevos con la misma forma',
    planReal.creaciones.every(c => !c.numCliente.startsWith('#')));
  comprobar('N', 'con cartera vacía no cambia lo que trae el archivo',
    aplicarFormatoLlave('#01-01-1', formatoLlave([])) === '#01-01-1');

  // ── Deshacer ──
  const recibo = {actualizaciones: planReal.actualizaciones,
                  creaciones: planReal.creaciones.map((c,i) => ({...c, clave:'n'+i}))};
  const des = planDeDeshacer(recibo);
  comprobar('N', 'deshacer repone tantos como actualizó', des.reponer.length === planReal.actualizaciones.length);
  comprobar('N', 'deshacer borra tantos como creó', des.borrar.length === planReal.creaciones.length);
  comprobar('N', 'un campo que antes no existía se repone a null, no se deja puesto',
    des.reponer.every(r => Object.values(r.datos).every(v => v === null)),
    des.reponer[0] && des.reponer[0].datos);

  // Reaplicar lo mismo no debe volver a escribir.
  const yaAplicada = carteraViva.map(c => {
    const e = rj.clientes.find(x => x.numCliente.replace('#','') === c.numCliente);
    return e ? {...c, ...planReal.actualizaciones.find(a => a.clave === c._key).datos} : c;
  });
  comprobar('N', 'aplicar dos veces el mismo archivo no reescribe nada',
    fusionarMIC(rj.clientes, yaAplicada).actualizar.length === 0,
    fusionarMIC(rj.clientes, yaAplicada).actualizar.length);
}else{
  console.log(`  · [N] saltado: no está ${RUTA_REAL} (la cartera real no viaja en el repo).`);
}

resumen();

function resumen(){
  console.log('');
  if(fallos){
    console.log(`✗ importar-mic: ${fallos} problema(s) de ${ok + fallos} comprobaciones.`);
    process.exit(1);
  }
  console.log(`✓ importar-mic: ${ok} comprobaciones, todas pasan.`);
  process.exit(0);
}
