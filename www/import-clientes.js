// ═══════════════════════════════════════════════════════════════
// import-clientes.js — Importar/Exportar clientes vía Excel (panel "Ajustes")
//
// QUÉ HACE: lee el listado semanal (Cliente Único / Nombre Cliente / Planes /
// Día Pago / Saldo) que ya se descarga y se guarda en Descargas, y arma
// clientes tipo "ruta" listos para la cartera — sin exigir deuda, cuota ni
// número de pagos, que ese Excel no trae.
//
// MODO PRUEBA, A PROPÓSITO: mientras el interruptor está encendido, todo lee
// y escribe en una clave propia de localStorage (IMP_LS_KEY), nunca en
// Firebase. Así se puede importar el Excel real, revisar que los clientes
// se leyeron bien, exportar de vuelta y comparar — todo sin tocar la
// cartera real ni una sola vez — hasta tocar "Aplicar a mi cartera real",
// que es el único botón que sí escribe a Firebase.
//
// DUPLICADOS, DOS CRITERIOS DISTINTOS PORQUE SIGNIFICAN COSAS DISTINTAS:
//   · Mismo Cliente Único que un numCliente ya en la cartera → certeza
//     razonable de que es el mismo cliente. Se excluye solo, no se re-agrega.
//   · Nombre parecido (mismo nombreSimilar() que ya usa guardarCliente) pero
//     Cliente Único distinto → ambiguo. Se separa en "Revisar" para que el
//     gestor decida caso por caso, nunca se excluye ni se importa solo.
//
// JS calcula, Kotlin presenta: este módulo no toca ninguna Activity. Vive
// como un panel más del esquema de Ajustes (ver _ajCampos en index.html) —
// AjustesCampos.kt no sabe qué es un Excel, solo pinta lo que este módulo
// le mande.
//
// ES module. DB/getList/nombreSimilar/buscarDuplicados/CREF/push/XLSX
// vienen del script principal vía puente window.X (ver index.html), mismo
// patrón que centro-envio.js ya usa.
// ═══════════════════════════════════════════════════════════════

// ── Estado del módulo ──────────────────────────────────────────
const IMP_LS_KEY = 'convau_import_prueba_v1';
// Recibo de la ÚLTIMA tanda aplicada a Firebase — SOLO claves reales de
// Firebase de exactamente esa aplicación, nada de campos que pudieran
// coincidir con otro cliente. Clave separada de IMP_LS_KEY a propósito:
// borrar la prueba nunca debe afectar el recibo, ni viceversa — son dos
// cosas distintas (lo que está listo para aplicar vs. lo que ya se aplicó).
const IMP_RECIBO_LS_KEY = 'convau_import_recibo_v1';
// Marca que la prueba actual es el RESTO de un intento que falló a medias.
// Sirve para que el recibo ACUMULE en el reintento en vez de sobrescribirse:
// si no, los aplicados del primer intento se quedarían sin forma de deshacer.
const IMP_RESTO_LS_KEY = 'convau_import_resto_v1';

// DÍA DE PAGO: normaliza texto de día de la semana, o si el Excel trae una
// fecha (8 de 459 filas del listado real lo hacían — dato mal exportado
// desde el sistema origen), calcula qué día de la semana le corresponde.
const IMP_DIAS_SEMANA = ['DOMINGO','LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'];

function _impDiaDesdeTexto(valor){
  const v = String(valor||'').trim().toUpperCase();
  if(!v) return '';
  if(IMP_DIAS_SEMANA.includes(v)) return v;
  // Formato DD/MM/AAAA, el único que apareció en el listado real.
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m){
    const [_, dd, mm, aaaa] = m;
    const fecha = new Date(Number(aaaa), Number(mm)-1, Number(dd));
    if(!isNaN(fecha.getTime())) return IMP_DIAS_SEMANA[fecha.getDay()];
  }
  return v; // Valor desconocido: se conserva tal cual, no se descarta la fila por esto.
}

// PLANES: "Activo" o "Con Plan Acti" (typo real del sistema origen, ambos
// vistos en el listado) marcan que el cliente traía plan y saldo — se anota
// en notas, NUNCA se usa para exigir deudaTotal/numeroPagos/cuotaSemanal:
// todos entran como ruta, sin excepción, tal como se acordó.
function _impTraiaPlan(valorPlanes){
  const v = String(valorPlanes||'').trim().toLowerCase();
  return v==='activo' || v.startsWith('con plan');
}

function _impFormatoMoneda(n){
  const num = Number(n);
  if(!isFinite(num)) return '';
  return '$' + num.toLocaleString('es-MX', {maximumFractionDigits:0});
}

/**
 * Lee el workbook ya parseado por XLSX.read() y devuelve clientes limpios,
 * saltando filas vacías. No escribe nada — solo lectura y normalización.
 */
function _impLeerWorkbook(wb){
  const hoja = wb.Sheets[wb.SheetNames[0]];
  // header:1 → array de arrays. Así se controla el mapeo de columnas por
  // nombre de encabezado real, sin asumir que la letra de columna (A, B,
  // C…) no vaya a cambiar en un export futuro.
  const filas = XLSX.utils.sheet_to_json(hoja, {header:1, defval:null});
  if(!filas.length) return {clientes:[], columnasFaltantes:['(archivo vacío)']};

  const encabezados = filas[0].map(h=>String(h||'').trim());
  const idx = {
    cliente: encabezados.indexOf('Cliente Único'),
    nombre:  encabezados.indexOf('Nombre Cliente'),
    planes:  encabezados.indexOf('Planes'),
    dia:     encabezados.indexOf('Día Pago'),
    saldo:   encabezados.indexOf('Saldo'),
  };
  const columnasFaltantes = [];
  if(idx.cliente===-1) columnasFaltantes.push('Cliente Único');
  if(idx.nombre===-1)  columnasFaltantes.push('Nombre Cliente');
  if(columnasFaltantes.length) return {clientes:[], columnasFaltantes};

  const clientes = [];
  for(let r=1; r<filas.length; r++){
    const fila = filas[r] || [];
    const numCliente = String(fila[idx.cliente]||'').trim();
    // Filtro real medido en el listado de prueba: 297 de 756 filas venían
    // así, espaciadoras del export original. Se saltan en silencio — no son
    // un error, son huecos esperados.
    if(!numCliente) continue;

    const nombre = String(fila[idx.nombre]||'').trim();
    if(!nombre) continue; // Fila con número pero sin nombre: no hay nada útil que importar.

    const planesRaw = idx.planes!==-1 ? fila[idx.planes] : null;
    const diaRaw = idx.dia!==-1 ? fila[idx.dia] : null;
    const saldoRaw = idx.saldo!==-1 ? fila[idx.saldo] : null;

    clientes.push({
      numCliente,
      nombre,
      diaPago: _impDiaDesdeTexto(diaRaw),
      traiaPlan: _impTraiaPlan(planesRaw),
      saldoOriginal: (saldoRaw!=null && saldoRaw!=='') ? Number(saldoRaw) : null,
    });
  }
  return {clientes, columnasFaltantes:[]};
}

/**
 * Clasifica contra la cartera real (window.getList()) SIEMPRE — incluso en
 * modo prueba — porque "ya existe" se refiere a la cartera de verdad, no a
 * lo que ya haya en la clave de prueba. Cruzar contra la propia prueba
 * pasada es responsabilidad de _impImportarNuevos(), no de esta función.
 */
function _impClasificar(clientesExcel){
  const cartera = window.getList ? window.getList() : [];
  const porNumero = new Map(cartera.map(c=>[String(c.numCliente||'').trim(), c]));

  const nuevos=[], yaExisten=[], revisar=[];
  for(const cli of clientesExcel){
    const existente = porNumero.get(cli.numCliente);
    if(existente){
      yaExisten.push(Object.assign({}, cli, {existenteNombre: existente.nombre}));
      continue;
    }
    const parecido = cartera.find(c => window.nombreSimilar && window.nombreSimilar(c.nombre||'', cli.nombre||''));
    if(parecido){
      revisar.push(Object.assign({}, cli, {parecidoA: parecido.nombre, parecidoNum: parecido.numCliente}));
      continue;
    }
    nuevos.push(cli);
  }
  return {nuevos, yaExisten, revisar};
}

// ── Modo prueba: localStorage aislado, cero Firebase ─────────────

function _impLeerPrueba(){
  try{
    const raw = localStorage.getItem(IMP_LS_KEY);
    return raw ? JSON.parse(raw) : [];
  }catch(e){ return []; }
}

function _impGuardarPrueba(lista){
  try{ localStorage.setItem(IMP_LS_KEY, JSON.stringify(lista)); }
  catch(e){ console.error('[ConvAU import] no se pudo guardar en localStorage', e); }
}

function _impBorrarPrueba(){
  try{ localStorage.removeItem(IMP_LS_KEY); }catch(e){}
}

// ── Recibo de la última tanda aplicada a Firebase ─────────────────

// El recibo vive en Firebase (nodo 'importRecibo'), NO en localStorage: así
// queda atado a la CUENTA del gestor y no al teléfono. Con localStorage no se
// podía deshacer desde un dispositivo lo aplicado desde otro — pasó de verdad
// el 10-ago-2026 con la cartera de García.
//
// _impReciboCache guarda la última copia leída para que _impEstadoPanel()
// siga siendo síncrona (el panel la llama para pintar y no puede esperar).
// Se refresca con _impCargarRecibo() al abrir el panel.
let _impReciboCache = null;

function _impRefRecibo(){ return window.ref(window.db, 'importRecibo'); }

function _impLeerRecibo(){ return _impReciboCache; }

window._impCargarRecibo = async function(){
  try{
    const snap = await window.get(_impRefRecibo());
    _impReciboCache = snap && snap.exists() ? snap.val() : null;
  }catch(e){
    console.error('[ConvAU import] no se pudo leer el recibo', e);
    _impReciboCache = null;
  }
  return _impReciboCache;
};

async function _impGuardarRecibo(recibo){
  _impReciboCache = recibo;
  try{ await window.update(window.ref(window.db), {importRecibo: recibo}); }
  catch(e){ console.error('[ConvAU import] no se pudo guardar el recibo', e); }
}

async function _impBorrarRecibo(){
  _impReciboCache = null;
  try{ await window.remove(_impRefRecibo()); }catch(e){}
}

/** Arma el objeto cliente completo, mismos campos que push(CREF,{…}) espera
 *  en guardarCliente — pero sin depender de inputs del DOM, porque el
 *  import no pasa por el formulario. Teléfono con placeholder claramente
 *  falso: guardarCliente() exige teléfono siempre, y este listado no lo
 *  trae — el gestor lo corrige después desde la ficha, como confirmó. */
function _impArmarCliente(cli){
  const notas = cli.traiaPlan
    ? `Importado con Plan Activo — Saldo registrado: ${_impFormatoMoneda(cli.saldoOriginal)}`.trim()
    : '';
  return {
    numCliente: cli.numCliente,
    nombre: cli.nombre,
    telefono: '0000000000',
    deudaTotal: 0,
    pagoInicial: 0,
    numeroPagos: 1,
    cuotaSemanal: 0,
    diaPago: cli.diaPago || '',
    fechaInicio: new Date().toISOString().split('T')[0],
    zona: '',
    notas,
    domicilio: '',
    domLat: null,
    domLng: null,
    tipo: 'ruta',
    pagosRealizados: 0,
    historialPagos: [],
    creadoEn: new Date().toISOString(),
  };
}

// ── Estado vivo del panel (lo que _ajCamposImportar() en index.html lee) ──
let _impArchivoNombre = '';
let _impResultado = null;      // {nuevos, yaExisten, revisar}
let _impModoPrueba = true;     // Encendido por default: nunca tocar Firebase sin decisión explícita.

window._impModoPruebaActivo = () => _impModoPrueba;

window._impSetModoPrueba = function(v){
  _impModoPrueba = !!v;
};

/**
 * Recibe el resultado del selector nativo de archivo (ver
 * AjustesPanelSheet.kt → leerArchivoYEmitir → evento "impArchivoLeido").
 * Ya NO depende de <input type="file"> ni de FileReader: el Ajustes que
 * abre este panel cierra MainActivity (ShellNav cerrarAlNavegar=true), así
 * que el WebView donde viviría un <input> no existe mientras el panel está
 * abierto — Kotlin lee los bytes con ContentResolver y los manda ya en
 * base64, mismo formato que XLSX.read() ya esperaba antes.
 */
window._impArchivoRecibido = function(base64, nombre, error){
  if(error){ return {ok:false, mensaje:error}; }
  if(!base64){ return {ok:false, mensaje:'No se eligió ningún archivo.'}; }

  try{
    const wb = XLSX.read(base64, {type:'base64'});
    const {clientes, columnasFaltantes} = _impLeerWorkbook(wb);
    if(columnasFaltantes.length){
      return {ok:false, mensaje:`El Excel no trae la(s) columna(s): ${columnasFaltantes.join(', ')}. Verifica que sea el listado correcto.`};
    }
    if(!clientes.length){
      return {ok:false, mensaje:'No se encontró ningún cliente con datos en ese archivo.'};
    }
    _impArchivoNombre = nombre || 'archivo.xlsx';
    _impResultado = _impClasificar(clientes);
    return {ok:true, mensaje:`Leído: ${clientes.length} cliente(s) en el archivo.`};
  }catch(e){
    console.error('[ConvAU import] error leyendo Excel', e);
    return {ok:false, mensaje:'No se pudo leer el archivo. ¿Es un .xlsx válido?'};
  }
};

/** Escribe los "nuevos" en el destino que corresponda según el interruptor.
 *  Modo prueba → localStorage. Modo real → Firebase, uno por uno, mismo
 *  push(CREF,{…}) que guardarCliente() usa. */
window._impImportarNuevos = async function(){
  if(!_impResultado || !_impResultado.nuevos.length){
    return {ok:false, mensaje:'No hay clientes nuevos para importar.'};
  }
  const armados = _impResultado.nuevos.map(_impArmarCliente);

  if(_impModoPrueba){
    const actual = _impLeerPrueba();
    const yaEnPrueba = new Set(actual.map(c=>c.numCliente));
    const agregar = armados.filter(c=>!yaEnPrueba.has(c.numCliente));
    _impGuardarPrueba(actual.concat(agregar));
    return {ok:true, mensaje:`${agregar.length} cliente(s) guardados en modo prueba (local, sin tocar Firebase).`};
  }

  let ok=0, fallidos=0;
  for(const c of armados){
    try{ await window.push(window.CREF, c); ok++; }
    catch(e){ console.error('[ConvAU import] fallo al guardar', c.numCliente, e); fallidos++; }
  }
  return {ok: fallidos===0, mensaje: fallidos
    ? `${ok} guardado(s), ${fallidos} fallaron. Revisa tu conexión e intenta de nuevo con los que faltan.`
    : `${ok} cliente(s) agregados a tu cartera real.`};
};

window._impExportarPrueba = async function(){
  const lista = _impLeerPrueba();
  if(!lista.length) return {ok:false, mensaje:'No hay nada en modo prueba para exportar.'};

  const filas = [['Cliente Único','Nombre Cliente','Día Pago','Notas']];
  lista.forEach(c=> filas.push([c.numCliente, c.nombre, c.diaPago, c.notas||'']));

  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws['!cols'] = [{wch:20},{wch:32},{wch:14},{wch:50}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Prueba import');

  const nombreArchivo = `convau-prueba-import-${new Date().toISOString().slice(0,10)}.xlsx`;
  try{
    if(window.guardarYCompartirArchivo){
      const base64 = XLSX.write(wb, {bookType:'xlsx', type:'base64'});
      await window.guardarYCompartirArchivo(nombreArchivo, base64);
    } else {
      XLSX.writeFile(wb, nombreArchivo);
    }
    return {ok:true, mensaje:`Exportado: ${lista.length} cliente(s).`};
  }catch(e){
    console.error('[ConvAU import] error exportando', e);
    return {ok:false, mensaje:'No se pudo exportar el archivo.'};
  }
};

window._impBorrarPruebaAccion = function(){
  const lista = _impLeerPrueba();
  _impBorrarPrueba();
  return {ok:true, mensaje:`Borrados ${lista.length} cliente(s) de prueba. La cartera real no se tocó.`};
};

/** El único camino que sí escribe a Firebase desde el modo prueba: cada
 *  cliente de la clave local se guarda con push(CREF,{…}), y solo si TODOS
 *  quedan bien se limpia la prueba — si alguno falla, la prueba se conserva
 *  intacta para reintentar, en vez de perder a medias lo que ya se aplicó. */
window._impAplicarPruebaAFirebase = async function(){
  const lista = _impLeerPrueba();
  if(!lista.length) return {ok:false, mensaje:'No hay nada en modo prueba para aplicar.'};

  // Cada entrada del recibo lleva la clave REAL que Firebase asignó (push().key),
  // no el numCliente ni ningún otro campo — es lo único que garantiza que
  // "Deshacer" borre exactamente esto y nada que pudiera coincidir por casualidad.
  const aplicados = [];
  const fallaron = [];
  for(const c of lista){
    try{
      const nuevoRef = await window.push(window.CREF, c);
      aplicados.push({clave: nuevoRef.key, numCliente: c.numCliente, nombre: c.nombre});
    }catch(e){
      console.error('[ConvAU import] fallo al aplicar', c.numCliente, e);
      fallaron.push(c);
    }
  }
  const fallidos = fallaron.length;

  // El recibo se guarda SIEMPRE que algo se haya aplicado, incluso si la
  // tanda quedó parcial: esos clientes ya son reales en Firebase, y sin el
  // recibo no habría forma de deshacer justo esos si hiciera falta.
  if(aplicados.length){
    let esReintento = false;
    try{ esReintento = localStorage.getItem(IMP_RESTO_LS_KEY)==='1'; }catch(e){}
    const previo = esReintento ? _impLeerRecibo() : null;
    await _impGuardarRecibo({
      fecha: new Date().toISOString(),
      // Reintento del mismo lote: se suma a lo ya aplicado, para que
      // "Deshacer" alcance las dos mitades y no solo la última.
      clientes: (previo && previo.clientes ? previo.clientes : []).concat(aplicados),
    });
  }

  if(fallidos===0){
    _impBorrarPrueba();
    try{ localStorage.removeItem(IMP_RESTO_LS_KEY); }catch(e){}
    return {ok:true, mensaje:`${aplicados.length} cliente(s) aplicados a tu cartera real. La prueba se limpió sola.`};
  }
  // BUG REAL (10-ago-2026): antes la prueba se conservaba ENTERA al fallar a
  // medias, así que al reintentar se volvían a escribir los que ya habían
  // pasado — en la cartera de García eso dejó 60 clientes duplicados 2 y 3
  // veces. Ahora solo quedan los que de verdad faltan.
  _impGuardarPrueba(fallaron);
  try{ localStorage.setItem(IMP_RESTO_LS_KEY,'1'); }catch(e){}
  return {ok:false, mensaje:`${aplicados.length} aplicados, ${fallidos} fallaron. Solo quedan esos ${fallidos} en la prueba — vuelve a intentar y no se duplicará nada.`};
};

/** Deshace SOLO la última tanda aplicada a Firebase — nunca clientes
 *  anteriores ni agregados a mano después. Borra por clave real de
 *  Firebase (window.remove, mismo mecanismo que eliminarCliente() ya usa),
 *  nunca por coincidencia de numCliente/nombre/notas — dos clientes
 *  distintos podrían compartir esos campos, la clave de Firebase no. */
window._impDeshacerUltimaImportacion = async function(){
  const recibo = _impLeerRecibo();
  if(!recibo || !recibo.clientes || !recibo.clientes.length){
    return {ok:false, mensaje:'No hay ninguna importación reciente que deshacer.'};
  }

  let ok=0, fallidos=0;
  const pendientes = [];
  for(const c of recibo.clientes){
    try{
      await window.remove(window.ref(window.db, `clientes/${c.clave}`));
      ok++;
    }catch(e){
      console.error('[ConvAU import] fallo al deshacer', c.numCliente, e);
      fallidos++;
      pendientes.push(c);
    }
  }

  if(fallidos===0){
    await _impBorrarRecibo();
    return {ok:true, mensaje:`${ok} cliente(s) eliminados de tu cartera real. Se deshizo la importación completa.`};
  }
  // Recibo parcial: solo queda lo que de verdad sigue pendiente de borrar,
  // para que un segundo intento no vuelva a pedir borrar lo que ya se borró.
  await _impGuardarRecibo({fecha: recibo.fecha, clientes: pendientes});
  return {ok:false, mensaje:`${ok} eliminados, ${fallidos} fallaron. Vuelve a intentar cuando tengas conexión — solo falta borrar esos ${fallidos}.`};
};

/** Lee el estado completo para pintar el panel — usado por _ajCamposImportar() en index.html. */
window._impEstadoPanel = function(){
  const prueba = _impLeerPrueba();
  const recibo = _impLeerRecibo();
  return {
    archivoNombre: _impArchivoNombre,
    modoPrueba: _impModoPrueba,
    resultado: _impResultado,
    pruebaConteo: prueba.length,
    pruebaLista: prueba,
    reciboConteo: recibo ? recibo.clientes.length : 0,
    reciboFecha: recibo ? recibo.fecha : '',
    reciboClientes: recibo ? recibo.clientes : [],
  };
};
