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

// ── EL RESPALDO DEL MIC ENTRA POR AQUÍ, COMO UN MODO MÁS ────────
// No es un módulo nuevo ni una pantalla nueva: es el mismo botón de
// elegir archivo, el mismo panel y el mismo "aplicar / deshacer". Lo
// único que cambia es de dónde salen los datos, y eso lo decide
// olfatear() mirando los bytes — no la extensión, que es una opinión.
import {
  olfatear, base64ABytes, extraerCarteraJSON, extraerMIC,
  fusionarMIC, planDeEscritura, planDeDeshacer, formatoLlave, zonasQueFaltan,
} from './import-mic.js';
import { abrirSQLite } from './lector-sqlite.js';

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
// ── DETECCIÓN TOLERANTE DE COLUMNAS ──────────────────────────────
// El listado de la semana 34 llegó con "Plan de Pago" donde el anterior
// decía "Planes". Con indexOf() exacto eso devolvía -1 y los 108
// clientes con plan entraban como si no lo tuvieran, en silencio. Un
// encabezado que cambia de una semana a otra no puede costar datos.
//
// _impNorm quita acentos, mayúsculas y todo lo que no sea letra o
// número, así que "Día Pago", "DIA_PAGO" y "día de pago" son el mismo
// texto para efectos de comparar.
function _impNorm(txt){
  return String(txt==null ? '' : txt)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Los alias van del más específico al más general A PROPÓSITO: "nombre
// cliente" tiene que ganarle a "nombre" para que, si el Excel trae las
// dos, cada una acabe donde va.
const _IMP_COLUMNAS = [
  {campo:'cliente',   etiqueta:'Cliente Único',  obligatoria:true,
   alias:['cliente unico','numero de cliente','numero cliente','num cliente','no cliente','clave cliente','id cliente','cliente']},
  {campo:'nombre',    etiqueta:'Nombre',         obligatoria:true,
   alias:['nombre cliente','nombre del cliente','nombre completo','cliente nombre','acreditado','nombre']},
  {campo:'plan',      etiqueta:'Plan de pago',   obligatoria:false,
   alias:['plan de pago','estatus del plan','estatus plan','tipo de plan','planes','plan']},
  {campo:'dia',       etiqueta:'Día de pago',    obligatoria:false,
   alias:['dia de pago','dia de cobro','dia pago','dia cobro','dia']},
  {campo:'saldo',     etiqueta:'Saldo',          obligatoria:false,
   alias:['saldo total','saldo insoluto','saldo actual','saldo','adeudo']},
  {campo:'telefono',  etiqueta:'Teléfono',       obligatoria:false,
   alias:['telefono celular','numero telefonico','telefonos','telefono','celulares','celular','tels','tel','cel']},
  {campo:'domicilio', etiqueta:'Domicilio',      obligatoria:false,
   alias:['domicilio completo','domicilio cliente','direccion cliente','domicilio','direccion','calle y numero']},
];

/**
 * Amarra cada campo a una columna del Excel en dos pases.
 *
 * PASE 1, coincidencia exacta: el encabezado normalizado ES uno de los
 * alias. Es el caso normal y no tiene riesgo.
 *
 * PASE 2, el encabezado CONTIENE un alias como palabra completa
 * ("Telefono Celular Cliente" → telefono). Aquí sí hay riesgo de agarrar
 * la columna equivocada, así que solo se acepta cuando hay UN único
 * candidato: si dos columnas compiten por el mismo campo, no se adivina
 * — se reporta como ambigua y el gestor decide viendo el nombre real.
 *
 * Una columna ya amarrada no se vuelve a ofrecer (usadas), para que el
 * alias suelto 'nombre' no se lleve la columna que ya es 'cliente'.
 */
function _impMapearColumnas(encabezados){
  const norm = encabezados.map(_impNorm);
  const usadas = new Set();
  const idx = {};
  const mapeo = [];
  const ambiguas = [];

  const anotar = (col, i, exacta) => {
    idx[col.campo] = i;
    usadas.add(i);
    mapeo.push({campo:col.campo, etiqueta:col.etiqueta,
                columna:String(encabezados[i]||'').trim(), exacta});
  };

  for(const col of _IMP_COLUMNAS){
    for(const a of col.alias){
      const i = norm.findIndex((n, j) => n === a && !usadas.has(j));
      if(i !== -1){ anotar(col, i, true); break; }
    }
  }

  for(const col of _IMP_COLUMNAS){
    if(idx[col.campo] !== undefined) continue;
    const candidatos = [];
    norm.forEach((n, j) => {
      if(usadas.has(j) || !n) return;
      // Palabra completa, no subcadena: así 'tel' no se cuela dentro de
      // 'telefono' ni 'dia' dentro de 'diario'.
      const pega = col.alias.some(a =>
        n === a || n.startsWith(a + ' ') || n.endsWith(' ' + a) || n.includes(' ' + a + ' '));
      if(pega) candidatos.push(j);
    });
    if(candidatos.length === 1) anotar(col, candidatos[0], false);
    else if(candidatos.length > 1){
      ambiguas.push({etiqueta:col.etiqueta,
                     columnas:candidatos.map(j => String(encabezados[j]||'').trim())});
    }
  }

  const faltantes = _IMP_COLUMNAS
    .filter(c => c.obligatoria && idx[c.campo] === undefined)
    .map(c => c.etiqueta);

  return {idx, mapeo, ambiguas, faltantes};
}

const IMP_DIAS_SEMANA = ['DOMINGO','LUNES','MARTES','MIERCOLES','JUEVES','VIERNES','SABADO'];

function _impDiaDesdeTexto(valor){
  if(valor==null || valor==='') return '';

  // CASO 1: la celda es una fecha de verdad. En el listado de la semana
  // 34 son 21 filas. Con cellDates llegan como Date; sin él, SheetJS las
  // entrega como número de serie de Excel — y ese número, pasado por
  // String(), se guardaba tal cual como "día de pago" ("46000").
  if(valor instanceof Date && !isNaN(valor.getTime())){
    return IMP_DIAS_SEMANA[valor.getDay()];
  }
  if(typeof valor === 'number' && isFinite(valor) && valor > 0){
    // Serie de Excel: el día 1 es el 1-ene-1900, y el ancla es el
    // 30-dic-1899 porque Excel cuenta un 29-feb-1900 que no existió.
    const fecha = new Date(Date.UTC(1899, 11, 30) + Math.round(valor) * 86400000);
    if(!isNaN(fecha.getTime())) return IMP_DIAS_SEMANA[fecha.getUTCDay()];
  }

  const v = String(valor).trim().toUpperCase();
  if(!v) return '';
  if(IMP_DIAS_SEMANA.includes(v)) return v;
  // Sin acento y sin variantes: MIÉRCOLES y SÁBADO se escriben de las dos
  // formas según quién exportó el archivo.
  const sinAcento = v.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  if(IMP_DIAS_SEMANA.includes(sinAcento)) return sinAcento;
  // Formato DD/MM/AAAA, como venía el listado anterior.
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m){
    const [_, dd, mm, aaaa] = m;
    const fecha = new Date(Number(aaaa), Number(mm)-1, Number(dd));
    if(!isNaN(fecha.getTime())) return IMP_DIAS_SEMANA[fecha.getDay()];
  }
  return v; // Valor desconocido: se conserva tal cual, no se descarta la fila por esto.
}

// ── TELÉFONOS ────────────────────────────────────────────────────
// En el listado real vienen de uno a seis por fila, separados por
// guion, guion con espacios o salto de línea, y cuatro celdas están
// guardadas como número en vez de texto. Los 151 números del archivo
// salen de 10 dígitos exactos, pero la normalización cubre las lada
// pegadas por si otro export las trae.
function _impTelefonos(valor){
  if(valor==null || valor==='') return {validos:[], dudosos:[]};

  // Se corta por separador real. El espacio simple NO separa: dentro de
  // un mismo número vienen como "83 4160 2440".
  const partes = String(valor).split(/[-\/,;|\n\r]+|\s{2,}| y /i);

  const validos = [];
  const dudosos = [];
  for(const parte of partes){
    let d = parte.replace(/\D/g, '');
    if(!d) continue;
    // Lada de país pegada, en las formas que se ven en la práctica.
    if(d.length===13 && d.startsWith('521')) d = d.slice(3);
    else if(d.length===13 && (d.startsWith('044') || d.startsWith('045'))) d = d.slice(3);
    else if(d.length===12 && d.startsWith('52')) d = d.slice(2);
    else if(d.length===11 && d.startsWith('1')) d = d.slice(1);

    if(d.length===10){ if(!validos.includes(d)) validos.push(d); }
    // Lo que no llega a 10 dígitos NO se tira: se guarda tal cual en
    // notas. Un teléfono incompleto sigue siendo un dato del que se
    // puede tirar; borrarlo en silencio no.
    else if(!dudosos.includes(parte.trim())) dudosos.push(parte.trim());
  }
  return {validos, dudosos};
}

// ── DOMICILIO ────────────────────────────────────────────────────
// El patrón del sistema origen es fijo: "CALLE Número: N Colonia: COL
// C.P: 87000". 82 de los 85 domicilios del listado lo siguen; los otros
// 3 son texto suelto ("florida") y se conservan tal cual, sin intentar
// interpretarlos.
function _impDomicilio(valor){
  const crudo = String(valor==null ? '' : valor).replace(/\s+/g, ' ').trim();
  if(!crudo) return {texto:'', colonia:'', cp:''};

  const m = crudo.match(/^(.*?)\s*n[uú]mero\s*:\s*(.*?)\s*colonia\s*:\s*(.*?)\s*c\.?\s*p\.?\s*:?\s*(\d{4,5})\s*$/i);
  if(m){
    const calle = m[1].trim();
    const numero = m[2].trim();
    const colonia = m[3].trim();
    const cp = m[4].trim();
    // "SN" es sin número: se escribe así, que es como se dice en campo.
    const numeroTexto = (/^s\/?n$/i.test(numero) || !numero) ? 'S/N' : numero;
    const partes = [];
    if(calle) partes.push(calle + ' ' + numeroTexto);
    if(colonia) partes.push('Col. ' + colonia);
    if(cp) partes.push('C.P. ' + cp);
    return {texto: partes.join(', '), colonia, cp};
  }

  // Sin el patrón completo: se intenta al menos rescatar el CP.
  const mcp = crudo.match(/c\.?\s*p\.?\s*:?\s*(\d{5})/i);
  return {texto: crudo, colonia:'', cp: mcp ? mcp[1] : ''};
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
  // header:1 → arreglo de arreglos. El mapeo de columnas se hace por
  // nombre de encabezado (ver _impMapearColumnas), nunca por letra de
  // columna: el orden cambia entre exports.
  const filas = XLSX.utils.sheet_to_json(hoja, {header:1, defval:null});
  if(!filas.length) return {clientes:[], mapa:{mapeo:[], ambiguas:[], faltantes:['(archivo vacío)']}};

  const encabezados = (filas[0]||[]).map(h => String(h==null?'':h).trim());
  const mapa = _impMapearColumnas(encabezados);
  if(mapa.faltantes.length) return {clientes:[], mapa};

  const idx = mapa.idx;
  const celda = (fila, campo) => (idx[campo]!==undefined ? fila[idx[campo]] : null);

  const clientes = [];
  for(let r=1; r<filas.length; r++){
    const fila = filas[r] || [];
    const numCliente = String(celda(fila,'cliente')||'').trim();
    // Filtro real medido en el listado de prueba: 297 de 756 filas venían
    // así, espaciadoras del export original. Se saltan en silencio — no son
    // un error, son huecos esperados.
    if(!numCliente) continue;

    const nombre = String(celda(fila,'nombre')||'').trim();
    if(!nombre) continue; // Fila con número pero sin nombre: no hay nada útil que importar.

    const saldoRaw = celda(fila,'saldo');
    const tel = _impTelefonos(celda(fila,'telefono'));
    const dom = _impDomicilio(celda(fila,'domicilio'));

    clientes.push({
      numCliente,
      nombre,
      diaPago: _impDiaDesdeTexto(celda(fila,'dia')),
      traiaPlan: _impTraiaPlan(celda(fila,'plan')),
      saldoOriginal: (saldoRaw!=null && saldoRaw!=='') ? Number(saldoRaw) : null,
      telefonos: tel.validos,
      telefonosDudosos: tel.dudosos,
      domicilio: dom.texto,
      colonia: dom.colonia,
      cp: dom.cp,
    });
  }
  return {clientes, mapa};
}

/**
 * Clasifica contra la cartera real (window.getList()) SIEMPRE — incluso en
 * modo prueba — porque "ya existe" se refiere a la cartera de verdad, no a
 * lo que ya haya en la clave de prueba. Cruzar contra la propia prueba
 * pasada es responsabilidad de _impImportarNuevos(), no de esta función.
 */
/**
 * ¿Son plausiblemente la misma persona?
 *
 * POR QUÉ NO SE USA nombreSimilar() TAL CUAL. Esa función da por
 * parecidos dos nombres cuando uno CONTIENE al otro, y eso se rompe con
 * nombres cortos: un cliente registrado como "As" (dos letras, caso real
 * en la cartera) hace juego con Castillo, Balderas, Castañón y con todo
 * lo que lleve "as" dentro. En el listado de la semana 34 eso mandó 111
 * clientes buenos a "revisar" apuntando todos al mismo "As".
 *
 * Aquí se exige que la parte contenida tenga al menos 8 caracteres —
 * suficiente para un apellido completo, imposible para una sílaba
 * suelta — y que además caiga en frontera de palabra, para que "Castillo"
 * no se dé por parecido a "Castillos del Norte" por accidente de letras.
 *
 * nombreSimilar() NO se toca: la usa guardarCliente() para avisar de
 * duplicados al capturar a mano y es una función protegida del proyecto.
 * Vale la pena revisar ese lado aparte, porque el mismo falso positivo
 * ocurre ahí — solo que de uno en uno y no de 111 en 111.
 */
const IMP_MIN_PARECIDO = 8;

function _impNormNombre(v){
  return String(v||'').toLowerCase().trim().replace(/\s+/g,' ');
}

/** Compara dos nombres YA normalizados. Ver _impPareceElMismo. */
function _impParecidoNorm(x, y){
  if(!x || !y) return false;
  if(x === y) return true;

  const corto = x.length <= y.length ? x : y;
  const largo = x.length <= y.length ? y : x;
  if(corto.length < IMP_MIN_PARECIDO) return false;

  // Frontera de palabra a los dos lados: o coincide desde el principio,
  // o va precedido de un espacio; y termina en espacio o al final.
  const i = largo.indexOf(corto);
  if(i === -1) return false;
  const antesOk = (i === 0) || largo[i-1] === ' ';
  const fin = i + corto.length;
  const despuesOk = (fin === largo.length) || largo[fin] === ' ';
  return antesOk && despuesOk;
}

function _impPareceElMismo(a, b){
  return _impParecidoNorm(_impNormNombre(a), _impNormNombre(b));
}

/**
 * Avisa el avance sin repintar la pantalla entera — ver _ajAvisoRapido en
 * index.html. Si el puente no está, no pasa nada: es informativo.
 */
function _impAvance(texto){
  try{ if(window._ajAvisoRapido) window._ajAvisoRapido(texto, ''); }catch(err){ window._traza && window._traza("import-clientes/_impAvance", err); }
}

/** Devuelve el control al navegador para que alcance a pintar. */
function _impRespirar(){
  return new Promise(r => setTimeout(r, 0));
}

/**
 * Clasifica contra la cartera real (window.getList()) SIEMPRE — incluso en
 * modo prueba — porque "ya existe" se refiere a la cartera de verdad, no a
 * lo que ya haya en la clave de prueba. Cruzar contra la propia prueba
 * pasada es responsabilidad de _impImportarNuevos(), no de esta función.
 *
 * POR QUÉ ES ASÍNCRONA Y POR TANDAS. Antes era un solo bucle sobre las 567
 * filas, y por cada fila recorría la cartera entera normalizando nombres
 * otra vez: cientos de miles de comparaciones con el hilo bloqueado. En el
 * teléfono eso son varios segundos en los que la pantalla NO puede
 * repintarse — o sea, varios segundos de "se quedó ahí" sin saber si está
 * cargando o si se trabó.
 *
 * Ahora los nombres de la cartera se normalizan UNA vez, y cada 50 filas se
 * suelta el hilo para que el aviso de avance alcance a verse.
 */
async function _impClasificar(clientesExcel){
  const cartera = window.getList ? window.getList() : [];
  const porNumero = new Map(cartera.map(c=>[String(c.numCliente||'').trim(), c]));

  // Normalizado una sola vez, no una vez por cada comparación.
  const nombresCartera = cartera.map(c=>({
    cliente: c,
    norm: _impNormNombre(c.nombre||'')
  })).filter(x=>x.norm);

  const nuevos=[], yaExisten=[], revisar=[];
  const total = clientesExcel.length;

  for(let i=0; i<total; i++){
    const cli = clientesExcel[i];

    if((i % 50)===0){
      _impAvance(`Revisando ${i} de ${total}…`);
      await _impRespirar();
    }

    const existente = porNumero.get(cli.numCliente);
    if(existente){
      yaExisten.push(Object.assign({}, cli, {existenteNombre: existente.nombre}));
      continue;
    }
    const normCli = _impNormNombre(cli.nombre||'');
    const parecido = normCli
      ? nombresCartera.find(x => _impParecidoNorm(x.norm, normCli))
      : null;
    if(parecido){
      revisar.push(Object.assign({}, cli, {
        parecidoA: parecido.cliente.nombre,
        parecidoNum: parecido.cliente.numCliente
      }));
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
  try{ localStorage.removeItem(IMP_LS_KEY); }catch(err){ window._traza && window._traza("import-clientes/_impBorrarPrueba", err); }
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
  try{ await window.remove(_impRefRecibo()); }catch(err){ window._traza && window._traza("import-clientes/_impBorrarRecibo", err); }
}

/** Arma el objeto cliente completo, mismos campos que push(CREF,{…}) espera
 *  en guardarCliente — pero sin depender de inputs del DOM, porque el
 *  import no pasa por el formulario. Teléfono con placeholder claramente
 *  falso: guardarCliente() exige teléfono siempre, y este listado no lo
 *  trae — el gestor lo corrige después desde la ficha, como confirmó. */
function _impArmarCliente(cli){
  const lineas = [];
  if(cli.traiaPlan){
    lineas.push(`Importado con Plan Activo — Saldo registrado: ${_impFormatoMoneda(cli.saldoOriginal)}`.trim());
  }
  // El cliente tiene UN campo de teléfono. El primero del Excel es el
  // que queda marcable desde la ficha; los demás no se pierden, se
  // anotan — en el listado real hay filas con hasta seis números y
  // cualquiera de ellos puede ser el que conteste.
  const otros = (cli.telefonos||[]).slice(1);
  if(otros.length) lineas.push('Otros teléfonos: ' + otros.join(' · '));
  if((cli.telefonosDudosos||[]).length){
    lineas.push('Teléfono incompleto en el listado: ' + cli.telefonosDudosos.join(' · '));
  }

  return {
    numCliente: cli.numCliente,
    nombre: cli.nombre,
    // Sin teléfono en el listado se mantiene el relleno falso: es lo que
    // hace VISIBLE en la ficha que falta capturarlo. Un cliente sin
    // número no puede verse igual que uno con número bueno.
    telefono: (cli.telefonos && cli.telefonos[0]) ? cli.telefonos[0] : '0000000000',
    deudaTotal: 0,
    pagoInicial: 0,
    numeroPagos: 1,
    cuotaSemanal: 0,
    diaPago: cli.diaPago || '',
    fechaInicio: new Date().toISOString().split('T')[0],
    zona: '',
    notas: lineas.join('\n'),
    domicilio: cli.domicilio || '',
    // Un domicilio escrito NO es una coordenada. Se queda en null a
    // propósito: la ubicación buena nace del GPS parado en la puerta, y
    // mandar la ruta a un punto en el que nadie ha estado es peor que
    // no tener punto.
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
let _impMapa = null;           // {mapeo, ambiguas, faltantes} del último archivo leído
let _impContacto = {conTel:0, conDom:0, total:0};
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
window._impArchivoRecibido = async function(base64, nombre, error){
  if(error){ return {ok:false, mensaje:error}; }
  if(!base64){ return {ok:false, mensaje:'No se eligió ningún archivo.'}; }

  // OLFATEAR PRIMERO. Hasta v359 esto asumía Excel y le daba cualquier
  // cosa a XLSX.read(); un .txt del MIC salía como "¿es un .xlsx
  // válido?", que manda a buscar donde no es.
  const olf = olfatear(base64);
  if(olf.formato === 'sqlite' || olf.formato === 'cartera-json'){
    return await _micArchivo(base64, nombre, olf);
  }

  // Cada etapa se anuncia ANTES de empezarla, y se suelta el hilo para
  // que alcance a pintarse. Sin esto, elegir el archivo dejaba la
  // pantalla muda varios segundos: no había forma de saber si estaba
  // trabajando o si se había trabado.
  _impAvance('Abriendo el archivo…');
  await _impRespirar();

  try{
    // cellDates: las celdas de fecha llegan como Date en vez de número de
    // serie. Sin esto, un "Día Pago" con fecha real se guardaba como
    // "46000" — 21 filas del listado de la semana 34.
    const wb = XLSX.read(base64, {type:'base64', cellDates:true});

    _impAvance('Leyendo las filas…');
    await _impRespirar();
    const {clientes, mapa} = _impLeerWorkbook(wb);
    _impMapa = mapa;
    if(mapa.faltantes.length){
      return {ok:false, mensaje:`El Excel no trae la(s) columna(s): ${mapa.faltantes.join(', ')}. Verifica que sea el listado correcto.`};
    }
    if(!clientes.length){
      return {ok:false, mensaje:'No se encontró ningún cliente con datos en ese archivo.'};
    }
    _impArchivoNombre = nombre || 'archivo.xlsx';
    _impResultado = await _impClasificar(clientes);
    _impContacto = {
      total: clientes.length,
      conTel: clientes.filter(c => (c.telefonos||[]).length).length,
      conDom: clientes.filter(c => c.domicilio).length,
    };
    return {ok:true, mensaje:`Leído: ${clientes.length} cliente(s) en el archivo.`};
  }catch(e){
    console.error('[ConvAU import] error leyendo Excel', e);
    // El motivo va DENTRO del mensaje. "¿Es un .xlsx válido?" a secas
    // manda a revisar el archivo cuando el problema puede ser otro.
    return {ok:false, mensaje:'No se pudo leer el archivo como Excel: ' + (e && e.message ? e.message : 'error desconocido') +
      '. Si es el respaldo del MIC, tiene que empezar por el texto base64 de un SQLite.'};
  }
};

/** Escribe los "nuevos" en el destino que corresponda según el interruptor.
 *  Modo prueba → localStorage. Modo real → Firebase, uno por uno, mismo
 *  push(CREF,{…}) que guardarCliente() usa. */
/**
 * ESCRIBIR EN LOTES, NO DE UNO EN UNO.
 *
 * EL PROBLEMA (medido el 11-ago-2026): guardar 347 clientes hacía 347
 * llamadas a push(). Cada una es un viaje a Firebase, y cada respuesta
 * dispara el escucha onValue de index.html, que hace SIEMPRE lo mismo:
 * descarga la cartera entera, la convierte a texto, la escribe en el
 * almacenamiento local y repinta todas las pantallas. O sea que el
 * trabajo no crecía con el número de clientes, sino con su cuadrado.
 * Con 347 clientes son 347 descargas completas de una cartera que va
 * creciendo — el teléfono se arrastra, y en uno más modesto se muere.
 * Es exactamente lo que le pasó a García con 400 clientes.
 *
 * LA CORRECCIÓN: Firebase permite escribir muchos hijos de una sola vez
 * con update(), usando claves generadas en el propio teléfono —
 * push(ref) sin valor devuelve una clave sin escribir nada. En tandas de
 * 100, esos 347 clientes pasan de 347 viajes a 4, y de 347 repintados
 * completos a 4.
 *
 * Además cada tanda es atómica: entra completa o no entra. Se acabó el
 * caso de quedarse a medias dentro de una misma tanda, que es lo que
 * dejó 60 clientes duplicados en la cartera de García.
 */
const IMP_TAMANO_LOTE = 100;

async function _impGuardarLote(clientes, verbo){
  const aplicados = [];
  const fallaron = [];

  for(let i=0; i<clientes.length; i+=IMP_TAMANO_LOTE){
    const tanda = clientes.slice(i, i+IMP_TAMANO_LOTE);
    _impAvance(`${verbo} ${Math.min(i+tanda.length, clientes.length)} de ${clientes.length}…`);
    await _impRespirar();

    // La clave se genera aquí, sin tocar la red: push(ref) sin valor solo
    // reserva el identificador. Así se sabe de antemano qué clave le toca
    // a cada cliente, que es justo lo que necesita el recibo para poder
    // deshacer exactamente esto y nada más.
    const cambios = {};
    const conClave = [];
    try{
      for(const c of tanda){
        const clave = window.push(window.CREF).key;
        cambios[clave] = c;
        conClave.push({clave, numCliente: c.numCliente, nombre: c.nombre});
      }
      await window.update(window.CREF, cambios);
      for(const x of conClave) aplicados.push(x);
    }catch(e){
      console.error('[ConvAU import] falló una tanda completa', e);
      for(const c of tanda) fallaron.push(c);
    }
  }
  return {aplicados, fallaron};
}

window._impImportarNuevos = async function(){
  if(!_impResultado || !_impResultado.nuevos.length){
    return {ok:false, mensaje:'No hay clientes nuevos para importar.'};
  }
  const armados = _impResultado.nuevos.map(_impArmarCliente);

  if(_impModoPrueba){
    _impAvance('Guardando en modo prueba…');
    const actual = _impLeerPrueba();
    const yaEnPrueba = new Set(actual.map(c=>c.numCliente));
    const agregar = armados.filter(c=>!yaEnPrueba.has(c.numCliente));
    _impGuardarPrueba(actual.concat(agregar));
    return {ok:true, mensaje:`${agregar.length} cliente(s) guardados en modo prueba (local, sin tocar Firebase).`};
  }

  const {aplicados, fallaron} = await _impGuardarLote(armados, 'Guardando');
  return {ok: fallaron.length===0, mensaje: fallaron.length
    ? `${aplicados.length} guardado(s), ${fallaron.length} fallaron. Revisa tu conexión e intenta de nuevo con los que faltan.`
    : `${aplicados.length} cliente(s) agregados a tu cartera real.`};
};

window._impExportarPrueba = async function(){
  const lista = _impLeerPrueba();
  if(!lista.length) return {ok:false, mensaje:'No hay nada en modo prueba para exportar.'};

  const filas = [['Cliente Único','Nombre Cliente','Día Pago','Teléfono','Domicilio','Notas']];
  lista.forEach(c=> filas.push([
    c.numCliente, c.nombre, c.diaPago,
    // El relleno falso no se exporta como si fuera un teléfono: en la
    // hoja de comparación tiene que verse el hueco.
    (c.telefono && c.telefono!=='0000000000') ? c.telefono : '',
    c.domicilio||'', c.notas||''
  ]));

  const ws = XLSX.utils.aoa_to_sheet(filas);
  ws['!cols'] = [{wch:20},{wch:32},{wch:12},{wch:14},{wch:46},{wch:40}];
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

  // Cada entrada del recibo lleva la clave REAL de Firebase, no el
  // numCliente ni ningún otro campo — es lo único que garantiza que
  // "Deshacer" borre exactamente esto y nada que pudiera coincidir por
  // casualidad. Con la escritura en lotes esa clave se conoce antes de
  // escribir (ver _impGuardarLote), así que el recibo es exacto incluso
  // si una tanda falla.
  const {aplicados, fallaron} = await _impGuardarLote(lista, 'Aplicando');
  const fallidos = fallaron.length;

  // El recibo se guarda SIEMPRE que algo se haya aplicado, incluso si la
  // tanda quedó parcial: esos clientes ya son reales en Firebase, y sin el
  // recibo no habría forma de deshacer justo esos si hiciera falta.
  if(aplicados.length){
    let esReintento = false;
    try{ esReintento = localStorage.getItem(IMP_RESTO_LS_KEY)==='1'; }catch(err){ window._traza && window._traza("import-clientes/_impAplicarPruebaAFirebase", err); }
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
    try{ localStorage.removeItem(IMP_RESTO_LS_KEY); }catch(err){ window._traza && window._traza("import-clientes/_impAplicarPruebaAFirebase", err); }
    return {ok:true, mensaje:`${aplicados.length} cliente(s) aplicados a tu cartera real. La prueba se limpió sola.`};
  }
  // BUG REAL (10-ago-2026): antes la prueba se conservaba ENTERA al fallar a
  // medias, así que al reintentar se volvían a escribir los que ya habían
  // pasado — en la cartera de García eso dejó 60 clientes duplicados 2 y 3
  // veces. Ahora solo quedan los que de verdad faltan. Con la escritura por
  // tandas atómicas, además, ya no puede fallar a la mitad de una tanda.
  _impGuardarPrueba(fallaron);
  try{ localStorage.setItem(IMP_RESTO_LS_KEY,'1'); }catch(err){ window._traza && window._traza("import-clientes/_impAplicarPruebaAFirebase", err); }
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

  // Borrar también va por tandas, y por el mismo motivo: 347 llamadas a
  // remove() son 347 repintados completos de la cartera. En Firebase,
  // poner null en un update() es borrar.
  let ok=0, fallidos=0;
  const pendientes = [];
  const todos = recibo.clientes;
  for(let i=0; i<todos.length; i+=IMP_TAMANO_LOTE){
    const tanda = todos.slice(i, i+IMP_TAMANO_LOTE);
    _impAvance(`Eliminando ${Math.min(i+tanda.length, todos.length)} de ${todos.length}…`);
    await _impRespirar();
    const cambios = {};
    for(const c of tanda) cambios[c.clave] = null;
    try{
      await window.update(window.CREF, cambios);
      ok += tanda.length;
    }catch(e){
      console.error('[ConvAU import] falló una tanda al deshacer', e);
      fallidos += tanda.length;
      for(const c of tanda) pendientes.push(c);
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
    mapeo: _impMapa ? _impMapa.mapeo : [],
    ambiguas: _impMapa ? _impMapa.ambiguas : [],
    contacto: _impContacto,
    pruebaConteo: prueba.length,
    pruebaLista: prueba,
    reciboConteo: recibo ? recibo.clientes.length : 0,
    reciboFecha: recibo ? recibo.fecha : '',
    reciboClientes: recibo ? recibo.clientes : [],
  };
};

/* ═══════════════════════════════════════════════════════════════════
 * RELLENAR DOMICILIOS DE CLIENTES QUE YA EXISTEN
 * ═══════════════════════════════════════════════════════════════════
 *
 * El importador guarda `domicilio: ''` aunque el Excel lo traiga. Los
 * clientes que entraron así se quedaron sin dirección, y el listado sí
 * la tenía — en el archivo de la semana 34, 82 de 567 filas.
 *
 * Esto la rellena. Es la ÚNICA función del proyecto que escribe sobre
 * clientes que ya existen, así que va con cuatro candados:
 *
 *   1. SOLO rellena si el domicilio está VACÍO. Nunca pisa lo que el
 *      gestor escribió: él estuvo parado en la puerta y el Excel no.
 *
 *   2. SOLO toca el campo `domicilio`. Se usa update() con una ruta por
 *      campo, no set() sobre el cliente — set() borraría todo lo demás,
 *      incluido el historial de pagos.
 *
 *   3. ENSEÑA antes de escribir. Devuelve la lista de qué va a cambiar
 *      y no toca nada hasta que se confirma. Una escritura sobre datos
 *      vivos que no se puede revisar antes no debería existir.
 *
 *   4. EN UNA SOLA LLAMADA. La lección de los 347 clientes: cada
 *      escritura suelta dispara el escucha onValue, que baja la cartera
 *      entera y repinta todo. Con update() multi-ruta son 82 cambios en
 *      un viaje, y un solo repintado.
 */

/** Qué se rellenaría. NO escribe nada. */
window._impPrevisualizarDomicilios = function(base64){
  if(typeof XLSX === 'undefined') return {ok:false, mensaje:'Falta la librería de Excel.'};
  let clientesExcel;
  try{
    const wb = XLSX.read(base64, {type:'base64', cellDates:true});
    const leido = _impLeerWorkbook(wb);
    if(leido.mapa.faltantes.length){
      return {ok:false, mensaje:'Al Excel le faltan columnas: '+leido.mapa.faltantes.join(', ')};
    }
    clientesExcel = leido.clientes;
  }catch(e){
    console.error('[ConvAU domicilios] leyendo Excel', e);
    return {ok:false, mensaje:'No se pudo leer el archivo.'};
  }

  // Del Excel: número -> domicilio, solo los que traen algo.
  const delExcel = new Map();
  for(const c of clientesExcel){
    const dom = String(c.domicilio||'').trim();
    const num = String(c.numCliente||'').trim();
    if(dom && num) delExcel.set(num, dom);
  }

  const cartera = window.getList ? window.getList() : [];
  const cambios = [], yaTienen = [], sinDato = [];
  for(const cli of cartera){
    const num = String(cli.numCliente||'').trim();
    const dom = delExcel.get(num);
    if(!dom){ sinDato.push(cli); continue; }
    if(String(cli.domicilio||'').trim()){ yaTienen.push(cli); continue; }
    cambios.push({clave: cli._k, nombre: cli.nombre, numCliente: num, domicilio: dom});
  }
  return {
    ok: true,
    cambios,
    resumen: {
      enExcel: delExcel.size,
      seRellenan: cambios.length,
      yaTenian: yaTienen.length,
      sinDatoEnExcel: sinDato.length,
    }
  };
};

/** Escribe lo que devolvió la previsualización. Nada más. */
window._impAplicarDomicilios = async function(cambios){
  if(!Array.isArray(cambios) || !cambios.length){
    return {ok:false, mensaje:'No hay nada que rellenar.'};
  }
  // Una ruta RELATIVA A CREF por cada campo: así NINGÚN otro dato del
  // cliente se toca. Es la misma forma que usa el importador para sus
  // tandas —window.update(window.CREF, cambios)— pero con rutas de dos
  // niveles: "claveDelCliente/domicilio".
  //
  // Con set() sobre el cliente se borraría todo lo demás, historial de
  // pagos incluido. Con update() y esta ruta, solo existe ese campo.
  const parche = {};
  for(const c of cambios){
    if(!c || !c.clave) continue;
    parche[c.clave + '/domicilio'] = String(c.domicilio||'');
  }
  const n = Object.keys(parche).length;
  if(!n) return {ok:false, mensaje:'No hay nada que rellenar.'};
  try{
    // UNA sola llamada: 82 cambios en un viaje y un solo repintado.
    await window.update(window.CREF, parche);
    return {ok:true, mensaje:'Listo: '+n+' domicilio(s) rellenados.'};
  }catch(e){
    console.error('[ConvAU domicilios] escribiendo', e);
    return {ok:false, mensaje:'No se pudo guardar: '+String((e && (e.code||e.message))||'error')};
  }
};

// ═══════════════════════════════════════════════════════════════
// MODO MIC — el respaldo del banco sobre la cartera
//
// TRES MONTONES Y NINGUNA SORPRESA. Leer el archivo NO escribe nada:
// deja a la vista cuántos se actualizan, cuántos se crearían y cuántos
// hay que mirar a mano. Solo "Aplicar" escribe, y lleva su recibo para
// poder deshacerlo entero.
//
// LO QUE NO SE TOCA DE UN CLIENTE QUE YA EXISTE: nombre, teléfono,
// domicilio, zona, día de pago, tipo, notas, fotos, pagos y convenios.
// Seis campos y nada más — y hay un validador que lo comprueba campo
// por campo sobre la cartera real, no de palabra.
// ═══════════════════════════════════════════════════════════════

const MIC_RECIBO_LS_KEY = 'convau_mic_recibo_v1';

let _micNombre = '';
let _micLectura = null;    // {clientes, avisos, formato, meta}
let _micFusion = null;
let _micPlan = null;
// ENCENDIDO. Venía apagado por precaución mía, no porque se pidiera: la
// razón era que actualizar una cifra se deshace reponiendo la anterior y
// crear se deshace borrando. El interruptor se queda para poder apagarlo,
// y el deshacer cubre las altas igual que las cifras — incluidas las
// zonas que se hayan dado de alta con ellas.
let _micCrearNuevos = true;

async function _micArchivo(base64, nombre, olf){
  _micNombre = nombre || 'archivo';
  _micLectura = _micFusion = _micPlan = null;

  try{
    if(olf.formato === 'cartera-json'){
      _impAvance('Leyendo la cartera…');
      await _impRespirar();
      _micLectura = extraerCarteraJSON(olf.texto);
    }else{
      _impAvance('Abriendo la base del MIC…');
      await _impRespirar();
      const bytes = base64ABytes(base64, olf.doble);
      const db = abrirSQLite(bytes);
      _impAvance('Leyendo clientes y créditos…');
      await _impRespirar();
      _micLectura = extraerMIC(db);
      if(!_micLectura.ok){
        // El reconocimiento ya dice QUÉ tabla o QUÉ columna falta y qué
        // columnas sí trae. Eso es lo que cierra la investigación.
        const r = _micLectura.reconocimiento;
        return {ok:false, mensaje:'No se reconoció el respaldo. ' +
          [...(r.faltan||[]), ...(r.columnasFaltan||[])].join(' · ')};
      }
    }
  }catch(e){
    console.error('[ConvAU MIC] error leyendo', e);
    return {ok:false, mensaje:'No se pudo leer el archivo: ' + (e && e.message ? e.message : 'error desconocido')};
  }

  if(!_micLectura.ok) return {ok:false, mensaje: _micLectura.error || 'No se pudo leer el archivo.'};
  if(!_micLectura.clientes.length) return {ok:false, mensaje:'El archivo no trae ningún cliente.'};

  _impAvance('Cruzando con tu cartera…');
  await _impRespirar();
  const cartera = window.getList ? window.getList() : [];
  _micRecalcular(cartera);

  const e = _micFusion.empate;
  if(e.empataron === 0){
    // ESTO ES LO QUE HAY QUE VER ANTES DE NADA. Si la llave del archivo
    // no es la de la cartera, ninguna cifra tiene dueño y no hay nada
    // que aplicar. Se dice con las dos muestras al lado para que se vea
    // en qué se diferencian.
    const delArchivo = _micLectura.clientes[0] ? _micLectura.clientes[0].numCliente : '—';
    const deLaCartera = cartera.find(c => c.numCliente) ;
    return {ok:false, mensaje:
      `Ninguno de los ${e.total} clientes del archivo empata con tu cartera. ` +
      `El archivo dice "${delArchivo}" y tu cartera "${deLaCartera ? deLaCartera.numCliente : '(vacía)'}". ` +
      `No se escribió nada.`};
  }
  return {ok:true, mensaje:`Leído: ${e.total} cliente(s), ${e.empataron} empatan con tu cartera.`};
}

window._micEstado = function(){
  if(!_micLectura) return null;
  return {
    nombre: _micNombre,
    formato: _micLectura.formato || 'mic',
    avisos: _micLectura.avisos || [],
    empate: _micFusion ? _micFusion.empate : null,
    resumen: _micPlan ? _micPlan.resumen : null,
    crearNuevos: _micCrearNuevos,
    zonasNuevas: _micPlan ? (_micPlan.zonasNuevas || []) : [],
    actualizar: _micFusion ? _micFusion.actualizar : [],
    nuevos: _micFusion ? _micFusion.nuevos : [],
    revisar: _micFusion ? _micFusion.revisar : [],
    sinCambio: _micFusion ? _micFusion.sinCambio : [],
    recibo: _micLeerRecibo(),
  };
};

window._micCancelar = function(){
  _micLectura = _micFusion = _micPlan = null; _micNombre = '';
};

window._micSetCrearNuevos = function(v){
  _micCrearNuevos = !!v;
  if(!_micLectura) return;
  _micRecalcular(window.getList ? window.getList() : []);
};

/**
 * Cruce y plan, en un solo sitio.
 *
 * LAS ZONAS SE CALCULAN AQUÍ Y NO AL APLICAR, a propósito: así el panel
 * puede decir CUÁNTAS zonas nuevas van a aparecer antes de escribir
 * nada. Una zona de más en el catálogo no rompe nada, pero enterarse
 * después de que la cartera ganó once nombres de colonia es justo el
 * tipo de sorpresa que hace desconfiar de un botón.
 */
function _micRecalcular(cartera){
  _micFusion = fusionarMIC(_micLectura.clientes, cartera, {crearNuevos:_micCrearNuevos});
  _micPlan = planDeEscritura(_micFusion, {incluirNuevos:_micCrearNuevos, formatoLlave:formatoLlave(cartera)});
  const catalogo = window.getZonas ? window.getZonas() : [];
  _micPlan.zonasNuevas = zonasQueFaltan(_micPlan.creaciones, catalogo);
  _micPlan.resumen.zonasNuevas = _micPlan.zonasNuevas.length;
}

/**
 * ESCRIBIR EN TANDAS, no de uno en uno. Es la misma razón por la que
 * _impGuardarLote existe: cada escritura suelta dispara el escucha
 * onValue de index.html, que descarga la cartera entera y repinta todo.
 * Con 150 actualizaciones eso son 150 descargas completas y el teléfono
 * se arrastra. update() con muchas rutas a la vez son 2 viajes.
 */
window._micAplicar = async function(){
  if(!_micPlan) return {ok:false, mensaje:'No hay nada leído.'};
  if(!window.ref || !window.db || !window.update){
    return {ok:false, mensaje:'No hay conexión con Firebase.'};
  }
  const {actualizaciones, creaciones} = _micPlan;
  const zonasNuevas = _micPlan.zonasNuevas || [];
  if(!actualizaciones.length && !creaciones.length){
    return {ok:false, mensaje:'No hay nada que escribir.'};
  }

  const hechas = [], creadas = [], zonasPuestas = [];
  const TANDA = 100;

  try{
    for(let i = 0; i < actualizaciones.length; i += TANDA){
      const tanda = actualizaciones.slice(i, i + TANDA);
      _impAvance(`Actualizando ${Math.min(i + tanda.length, actualizaciones.length)} de ${actualizaciones.length}…`);
      await _impRespirar();
      const rutas = {};
      for(const a of tanda){
        for(const [k, v] of Object.entries(a.datos)) rutas[`clientes/${a.clave}/${k}`] = v;
      }
      await window.update(window.ref(window.db), rutas);
      hechas.push(...tanda);
    }

    for(let i = 0; i < creaciones.length; i += TANDA){
      const tanda = creaciones.slice(i, i + TANDA);
      _impAvance(`Creando ${Math.min(i + tanda.length, creaciones.length)} de ${creaciones.length}…`);
      await _impRespirar();
      const rutas = {};
      const conClave = [];
      for(const c of tanda){
        // push(ref) sin valor devuelve una clave SIN escribir nada: así
        // la tanda entera entra de una vez y es atómica.
        const clave = window.push(window.ref(window.db, 'clientes')).key;
        rutas[`clientes/${clave}`] = c;
        conClave.push({...c, clave});
      }
      await window.update(window.ref(window.db), rutas);
      creadas.push(...conClave);
    }

    // ── LAS ZONAS, DESPUÉS DE LOS CLIENTES Y NO ANTES ──────────────
    // Si fallara a la mitad, una zona de más en el catálogo no le hace
    // nada a nadie —es un nombre elegible— mientras que un cliente con
    // una zona que no está en el catálogo se ve raro en el tablero. Así
    // que primero la gente y luego el catálogo.
    //
    // De una sola escritura y con las claves generadas en el teléfono,
    // por la misma carrera que ya mordió en «recuperar zonas»: entre el
    // primer push y que Firebase avise pasan segundos, y en esa ventana
    // una segunda pasada vuelve a ver las mismas como faltantes y las
    // escribe otra vez.
    if(zonasNuevas.length){
      _impAvance(`Dando de alta ${zonasNuevas.length} zona(s)…`);
      await _impRespirar();
      const rutas = {};
      for(const z of zonasNuevas){
        const clave = window.push(window.ref(window.db, 'zonas')).key;
        rutas[`zonas/${clave}`] = z;
        zonasPuestas.push({clave, nombre:z});
      }
      await window.update(window.ref(window.db), rutas);
    }
  }catch(err){
    console.error('[ConvAU MIC] error aplicando', err);
    // Lo aplicado hasta aquí SE GUARDA en el recibo igualmente: si no,
    // lo escrito a medias se quedaría sin forma de deshacerse.
    _micGuardarRecibo({actualizaciones:hechas, creaciones:creadas, zonas:zonasPuestas, fecha:new Date().toISOString(), aMedias:true});
    return {ok:false, mensaje:`Falló a la mitad: se escribieron ${hechas.length} actualización(es) y ${creadas.length} alta(s). ` +
      `Quedaron en el recibo, se pueden deshacer. Motivo: ${err && err.message ? err.message : 'error desconocido'}`};
  }

  _micGuardarRecibo({actualizaciones:hechas, creaciones:creadas, zonas:zonasPuestas, fecha:new Date().toISOString(), aMedias:false});
  _micLectura = _micFusion = _micPlan = null;
  return {ok:true, mensaje:`Listo: ${hechas.length} cliente(s) actualizado(s)` +
    (creadas.length ? `, ${creadas.length} creado(s)` : '') +
    (zonasPuestas.length ? ` y ${zonasPuestas.length} zona(s) dadas de alta` : '') + '.'};
};

window._micDeshacer = async function(){
  const recibo = _micLeerRecibo();
  if(!recibo) return {ok:false, mensaje:'No hay ninguna importación que deshacer.'};
  if(!window.ref || !window.db || !window.update) return {ok:false, mensaje:'No hay conexión con Firebase.'};

  const plan = planDeDeshacer(recibo);
  try{
    const rutas = {};
    for(const r of plan.reponer){
      for(const [k, v] of Object.entries(r.datos)) rutas[`clientes/${r.clave}/${k}`] = v;
    }
    for(const clave of plan.borrar) rutas[`clientes/${clave}`] = null;
    // Solo las zonas que dio de alta ESTA importación, por su clave. No
    // por nombre: si el gestor ya tenía esa colonia, su entrada es otra
    // y no se toca.
    for(const z of (recibo.zonas || [])) if(z.clave) rutas[`zonas/${z.clave}`] = null;
    _impAvance(`Deshaciendo ${plan.reponer.length + plan.borrar.length}…`);
    await _impRespirar();
    await window.update(window.ref(window.db), rutas);
  }catch(err){
    return {ok:false, mensaje:'No se pudo deshacer: ' + (err && err.message ? err.message : 'error desconocido')};
  }
  _micBorrarRecibo();
  const nz = (recibo.zonas || []).length;
  return {ok:true, mensaje:`Deshecho: ${plan.reponer.length} cifra(s) repuesta(s)` +
    (plan.borrar.length ? `, ${plan.borrar.length} cliente(s) eliminado(s)` : '') +
    (nz ? ` y ${nz} zona(s) retiradas del catálogo` : '') + '.'};
};

function _micLeerRecibo(){
  try{
    const t = localStorage.getItem(MIC_RECIBO_LS_KEY);
    return t ? JSON.parse(t) : null;
  }catch(err){ window._traza && window._traza('import-clientes/_micLeerRecibo', err); return null; }
}
function _micGuardarRecibo(r){
  try{ localStorage.setItem(MIC_RECIBO_LS_KEY, JSON.stringify(r)); }
  catch(err){ window._traza && window._traza('import-clientes/_micGuardarRecibo', err); }
}
function _micBorrarRecibo(){
  try{ localStorage.removeItem(MIC_RECIBO_LS_KEY); }
  catch(err){ window._traza && window._traza('import-clientes/_micBorrarRecibo', err); }
}

// ═══════════════════════════════════════════════════════════════
// AGRUPAR ZONAS — el puente
//
// La cuenta y el plan viven en agrupar-zonas.js, que no sabe nada de
// Firebase ni del DOM y se prueba entero en node. Aquí solo está lo que
// toca la base: leer la cartera, escribir en tandas y guardar el recibo.
//
// VIVE EN ESTE ARCHIVO Y NO EN OTRO porque agrupar es exactamente el
// mismo trabajo que aplicar el respaldo: reescribir un campo en muchos
// clientes de una vez, sin disparar el escucha una vez por cliente, y
// dejando con qué deshacerlo. Duplicar ese lote en otro sitio sería
// duplicar la parte que ya costó afinar.
// ═══════════════════════════════════════════════════════════════

import { proponerGrupos, planDeAgrupar, planDeDesagrupar } from './agrupar-zonas.js';

// Las colonias que el gestor sacó a mano. SOBREVIVEN a la propuesta: si
// dijo que Praderas no va con Framboyanes, no tiene que volver a decirlo
// en la siguiente importación.
const GRP_EXCLUIDAS_LS_KEY = 'convau_grupos_excluidas_v1';
const GRP_RECIBO_LS_KEY    = 'convau_grupos_recibo_v1';

let _grpPropuesta = null;

function _grpLeerExcluidas(){
  try{
    const t = localStorage.getItem(GRP_EXCLUIDAS_LS_KEY);
    const a = t ? JSON.parse(t) : [];
    return Array.isArray(a) ? a : [];
  }catch(err){ window._traza && window._traza('import-clientes/_grpLeerExcluidas', err); return []; }
}
function _grpGuardarExcluidas(a){
  try{ localStorage.setItem(GRP_EXCLUIDAS_LS_KEY, JSON.stringify(a)); }
  catch(err){ window._traza && window._traza('import-clientes/_grpGuardarExcluidas', err); }
}
function _grpLeerRecibo(){
  try{
    const t = localStorage.getItem(GRP_RECIBO_LS_KEY);
    return t ? JSON.parse(t) : null;
  }catch(err){ window._traza && window._traza('import-clientes/_grpLeerRecibo', err); return null; }
}
function _grpGuardarRecibo(r){
  try{ localStorage.setItem(GRP_RECIBO_LS_KEY, JSON.stringify(r)); }
  catch(err){ window._traza && window._traza('import-clientes/_grpGuardarRecibo', err); }
}
function _grpBorrarRecibo(){
  try{ localStorage.removeItem(GRP_RECIBO_LS_KEY); }
  catch(err){ window._traza && window._traza('import-clientes/_grpBorrarRecibo', err); }
}

/** Recalcula la propuesta con las exclusiones puestas. No escribe nada. */
window._grpCalcular = function(){
  const cartera = window.getList ? window.getList() : [];
  const excluidas = _grpLeerExcluidas();
  const p = proponerGrupos(cartera, {excluidas});
  const plan = planDeAgrupar(cartera, p.grupos);
  _grpPropuesta = {...p, excluidas, cambios: plan.cambios,
                   zonasARetirar: plan.zonasARetirar, cartera: cartera.length};
  return _grpPropuesta;
};

window._grpEstado = function(){
  return {propuesta: _grpPropuesta, excluidas: _grpLeerExcluidas(), recibo: _grpLeerRecibo()};
};

window._grpCerrar = function(){ _grpPropuesta = null; };

/** Saca una colonia del grupo donde cayó y recalcula. */
window._grpExcluir = function(zona){
  const z = String(zona || '').trim();
  if(!z) return _grpPropuesta;
  const a = _grpLeerExcluidas();
  if(!a.includes(z)){ a.push(z); _grpGuardarExcluidas(a); }
  return window._grpCalcular();
};

/** Devuelve todas las exclusiones y recalcula desde cero. */
window._grpOlvidarExclusiones = function(){
  _grpGuardarExcluidas([]);
  return window._grpCalcular();
};

/**
 * Escribe la zona nueva en los clientes que se mueven, y ajusta el
 * catálogo.
 *
 * EL ORDEN IMPORTA, y es el mismo del importador: primero la gente,
 * luego el catálogo. Si fallara a la mitad, un cliente con una zona que
 * no está en el catálogo se ve raro en el tablero, mientras que un
 * nombre de más en el catálogo no le hace nada a nadie.
 */
window._grpAplicar = async function(){
  if(!_grpPropuesta) return {ok:false, mensaje:'No hay ninguna propuesta calculada.'};
  if(!window.ref || !window.db || !window.update){
    return {ok:false, mensaje:'No hay conexión con Firebase.'};
  }
  const cambios = _grpPropuesta.cambios || [];
  if(!cambios.length) return {ok:false, mensaje:'No hay ningún cliente que cambiar de zona.'};

  const hechos = [];
  const zonasAltas = [], zonasBajas = [];
  const TANDA = 100;

  try{
    for(let i = 0; i < cambios.length; i += TANDA){
      const tanda = cambios.slice(i, i + TANDA);
      _impAvance(`Reagrupando ${Math.min(i + tanda.length, cambios.length)} de ${cambios.length}…`);
      await _impRespirar();
      const rutas = {};
      for(const c of tanda) rutas[`clientes/${c.clave}/zona`] = c.a;
      await window.update(window.ref(window.db), rutas);
      hechos.push(...tanda);
    }

    // ── EL CATÁLOGO, CON LAS CLAVES REALES ─────────────────────────
    // Se lee la base en vez de fiarse de window.getZonas(), que da los
    // NOMBRES y no las claves. Borrar por nombre borraría también la
    // entrada de un gestor que tuviera esa colonia por su cuenta.
    _impAvance('Ajustando el catálogo de zonas…');
    await _impRespirar();
    const snap = await window.get(window.ref(window.db, 'zonas'));
    const data = (snap && snap.val()) || {};
    const rutas = {};

    const retirar = new Set((_grpPropuesta.zonasARetirar || []).map(z => String(z).trim()));
    for(const [clave, nombre] of Object.entries(data)){
      if(retirar.has(String(nombre || '').trim())){
        rutas[`zonas/${clave}`] = null;
        zonasBajas.push({clave, nombre});
      }
    }
    const hay = new Set(Object.values(data).map(z => String(z || '').trim()));
    for(const g of (_grpPropuesta.grupos || [])){
      if(hay.has(g.nombre)) continue;
      const clave = window.push(window.ref(window.db, 'zonas')).key;
      rutas[`zonas/${clave}`] = g.nombre;
      zonasAltas.push({clave, nombre:g.nombre});
    }
    if(Object.keys(rutas).length) await window.update(window.ref(window.db), rutas);
  }catch(err){
    console.error('[ConvAU grupos] error aplicando', err);
    _grpGuardarRecibo({cambios:hechos, zonasAltas, zonasBajas, fecha:new Date().toISOString(), aMedias:true});
    return {ok:false, mensaje:`Falló a la mitad: se movieron ${hechos.length} cliente(s). ` +
      `Quedaron en el recibo, se pueden deshacer. Motivo: ${err && err.message ? err.message : 'error desconocido'}`};
  }

  _grpGuardarRecibo({cambios:hechos, zonasAltas, zonasBajas, fecha:new Date().toISOString(), aMedias:false});
  _grpPropuesta = null;
  return {ok:true, mensaje:`Listo: ${hechos.length} cliente(s) reagrupado(s)` +
    (zonasBajas.length ? `, ${zonasBajas.length} colonia(s) retiradas del catálogo` : '') +
    (zonasAltas.length ? ` y ${zonasAltas.length} dada(s) de alta` : '') + '.'};
};

/**
 * Cada cliente vuelve a SU colonia, la que traía en el recibo.
 *
 * No se recalcula nada: si la cartera cambió entre aplicar y deshacer,
 * un recálculo devolvería a un sitio que no es de donde salió.
 */
window._grpDeshacer = async function(){
  const recibo = _grpLeerRecibo();
  if(!recibo) return {ok:false, mensaje:'No hay ningún reagrupamiento que deshacer.'};
  if(!window.ref || !window.db || !window.update) return {ok:false, mensaje:'No hay conexión con Firebase.'};

  const plan = planDeDesagrupar(recibo);
  const TANDA = 100;
  try{
    for(let i = 0; i < plan.reponer.length; i += TANDA){
      const tanda = plan.reponer.slice(i, i + TANDA);
      _impAvance(`Devolviendo ${Math.min(i + tanda.length, plan.reponer.length)} de ${plan.reponer.length}…`);
      await _impRespirar();
      const rutas = {};
      for(const r of tanda) rutas[`clientes/${r.clave}/zona`] = r.zona;
      await window.update(window.ref(window.db), rutas);
    }
    // El catálogo vuelve por CLAVE, igual que en el importador: la
    // entrada que se retiró se repone con su nombre, y la que se dio de
    // alta se quita. Por nombre se llevaría por delante una entrada que
    // el gestor hubiera creado él mismo mientras tanto.
    const rutas = {};
    for(const z of (recibo.zonasBajas || [])) if(z.clave) rutas[`zonas/${z.clave}`] = z.nombre;
    for(const z of (recibo.zonasAltas || [])) if(z.clave) rutas[`zonas/${z.clave}`] = null;
    if(Object.keys(rutas).length){
      await _impRespirar();
      await window.update(window.ref(window.db), rutas);
    }
  }catch(err){
    return {ok:false, mensaje:'No se pudo deshacer: ' + (err && err.message ? err.message : 'error desconocido')};
  }
  _grpBorrarRecibo();
  _grpPropuesta = null;
  return {ok:true, mensaje:`Deshecho: ${plan.reponer.length} cliente(s) devuelto(s) a su colonia.`};
};
