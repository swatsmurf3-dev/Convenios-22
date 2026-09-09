// ═══════════════════════════════════════════════════════════════
// lector-sqlite.js — Leer un archivo SQLite sin librerías
//
// POR QUÉ ESTO Y NO sql.js. La alternativa era sql.js: 1.5 MB de WASM
// que el CI tendría que bajar, con un `locateFile` que hay que acertar
// dentro del WebView de Capacitor y que NO se puede comprobar desde el
// teléfono — se comprueba compilando. Este lector se prueba entero en
// node contra bases reales antes de entregar, no baja nada, y no puede
// fallar por una ruta de WASM que solo existe dentro del APK.
//
// QUÉ HACE Y QUÉ NO. Recorre árboles-B de TABLA y devuelve filas. No
// hay SQL, ni índices, ni WHERE, ni JOIN: eso se hace en JavaScript con
// las filas ya en memoria, que para 207 clientes y 503 créditos es
// instantáneo. Tampoco escribe nada — el archivo del banco se abre y se
// suelta.
//
// LO QUE SÍ TIENE QUE ESTAR BIEN, porque un fallo aquí se ve como un
// dato equivocado y no como un error:
//   · desbordamiento (overflow) — un domicilio largo no cabe en la
//     página y se continúa en otra. Sin esto el texto sale cortado.
//   · páginas interiores — una tabla de más de una página tiene un
//     árbol. Sin esto solo se leen las primeras filas y NADIE lo nota.
//   · el rowid como alias de INTEGER PRIMARY KEY — esa columna viene
//     NULL en el registro y su valor real es la llave de la fila.
//
// JS calcula, Kotlin presenta: Kotlin solo entrega los bytes.
//
// ES module puro, sin DOM y sin window. Se importa igual desde la app
// y desde herramientas/lector-sqlite.mjs.
// ═══════════════════════════════════════════════════════════════

// ── Enteros grandes sin BigInt ────────────────────────────────
// SQLite guarda enteros de hasta 8 bytes. Los montos y las fechas del
// respaldo caben de sobra en un Number, pero un folio de 8 bytes mal
// leído da un número distinto y calladito. Se leen con precisión de
// Number y se marca el caso raro en vez de mentir.
const MAX_SEGURO = Number.MAX_SAFE_INTEGER;

class ErrorSQLite extends Error {
  constructor(mensaje, detalle){
    super(mensaje);
    this.name = 'ErrorSQLite';
    this.detalle = detalle || {};
  }
}

/** varint de SQLite: hasta 9 bytes, 7 bits útiles por byte salvo el
 *  noveno, que aporta los 8. Devuelve [valor, bytesLeídos]. */
function leerVarint(vista, pos){
  let valor = 0;
  for(let i = 0; i < 8; i++){
    const b = vista.getUint8(pos + i);
    valor = valor * 128 + (b & 0x7f);
    if((b & 0x80) === 0) return [valor, i + 1];
  }
  // Noveno byte: los 8 bits completos.
  valor = valor * 256 + vista.getUint8(pos + 8);
  return [valor, 9];
}

/** Entero con signo de n bytes, big-endian. */
function leerEnteroBE(vista, pos, n){
  if(n === 0) return 0;
  let v = 0;
  for(let i = 0; i < n; i++) v = v * 256 + vista.getUint8(pos + i);
  // Complemento a dos sobre n bytes.
  const techo = Math.pow(2, n * 8);
  if(v >= techo / 2) v -= techo;
  return v;
}

function decodificador(codificacion){
  if(codificacion === 2) return new TextDecoder('utf-16le');
  if(codificacion === 3) return new TextDecoder('utf-16be');
  return new TextDecoder('utf-8');
}

/**
 * Abre el archivo y deja listo el acceso a las tablas.
 * @param {Uint8Array} bytes  el archivo completo
 */
export function abrirSQLite(bytes){
  if(!bytes || bytes.length < 100){
    throw new ErrorSQLite('El archivo es demasiado corto para ser una base de datos.', {tamano: bytes ? bytes.length : 0});
  }
  const cabecera = new TextDecoder('latin1').decode(bytes.subarray(0, 16));
  if(cabecera !== 'SQLite format 3\u0000'){
    throw new ErrorSQLite('El archivo no es una base de datos SQLite.', {inicio: cabecera.slice(0, 15)});
  }

  const vista = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Tamaño de página: 512..32768, y el 1 significa 65536 (no cabe en u16).
  let tamanoPagina = vista.getUint16(16);
  if(tamanoPagina === 1) tamanoPagina = 65536;
  if(tamanoPagina < 512 || (tamanoPagina & (tamanoPagina - 1)) !== 0){
    throw new ErrorSQLite('Tamaño de página inválido en la cabecera.', {tamanoPagina});
  }
  const reservado = vista.getUint8(20);
  const util = tamanoPagina - reservado;          // "usable size" del formato
  const codificacion = vista.getUint32(56) || 1;
  const totalPaginas = Math.floor(bytes.length / tamanoPagina);
  const texto = decodificador(codificacion);

  const db = {
    bytes, vista, tamanoPagina, util, codificacion, totalPaginas, texto,
    tamanoArchivo: bytes.length,
  };

  // sqlite_master vive SIEMPRE en la página 1.
  const maestro = _filasDeArbol(db, 1, 'sqlite_master');
  db.objetos = maestro.map(f => ({
    tipo:   f.valores[0],
    nombre: f.valores[1],
    tabla:  f.valores[2],
    raiz:   f.valores[3],
    sql:    f.valores[4],
  }));

  return {
    /** Nombres de las tablas reales (sin índices ni vistas). */
    tablas(){
      return db.objetos.filter(o => o.tipo === 'table' && o.raiz > 0).map(o => o.nombre);
    },
    /** El CREATE TABLE tal cual, para diagnosticar sin adivinar. */
    sqlDe(nombre){
      const o = _buscarTabla(db, nombre);
      return o ? String(o.sql || '') : null;
    },
    /** Nombres de columna en el orden del registro. */
    columnas(nombre){
      const o = _buscarTabla(db, nombre);
      if(!o) return null;
      return _columnasDeSQL(String(o.sql || ''));
    },
    /**
     * Filas como objetos {columna: valor}. `limite` corta la lectura —
     * útil para olfatear un archivo grande sin cargarlo entero.
     */
    filas(nombre, limite){
      const o = _buscarTabla(db, nombre);
      if(!o) throw new ErrorSQLite(`La base no tiene la tabla "${nombre}".`, {tablas: db.objetos.map(x => x.nombre)});
      const cols = _columnasDeSQL(String(o.sql || ''));
      const alias = _indiceAliasRowid(String(o.sql || ''), cols);
      const crudas = _filasDeArbol(db, o.raiz, nombre, limite);
      return crudas.map(f => {
        const fila = {};
        for(let i = 0; i < cols.length; i++){
          let v = f.valores[i];
          // INTEGER PRIMARY KEY se guarda NULL: su valor es el rowid.
          if(v == null && i === alias) v = f.rowid;
          fila[cols[i]] = v === undefined ? null : v;
        }
        fila._rowid = f.rowid;
        return fila;
      });
    },
    /** Cuántas filas tiene, sin materializarlas todas. */
    cuantas(nombre){
      const o = _buscarTabla(db, nombre);
      if(!o) return 0;
      return _contarArbol(db, o.raiz);
    },
    info(){
      return {
        tamanoArchivo: db.tamanoArchivo,
        tamanoPagina: db.tamanoPagina,
        totalPaginas: db.totalPaginas,
        codificacion: db.codificacion === 1 ? 'UTF-8' : (db.codificacion === 2 ? 'UTF-16le' : 'UTF-16be'),
        tablas: db.objetos.filter(o => o.tipo === 'table').length,
      };
    },
  };
}

function _buscarTabla(db, nombre){
  const n = String(nombre || '').toLowerCase();
  return db.objetos.find(o => o.tipo === 'table' && String(o.nombre).toLowerCase() === n) || null;
}

// ── El CREATE TABLE, leído lo justo ──────────────────────────
// No es un parser de SQL y no pretende serlo: solo saca los nombres de
// columna en orden. Respeta paréntesis anidados (DECIMAL(10,2)),
// comillas de los tres tipos y CONSTRAINT/PRIMARY KEY sueltos al final,
// que no son columnas.
const _PALABRAS_NO_COLUMNA = new Set(['constraint','primary','unique','check','foreign','key']);

function _columnasDeSQL(sql){
  const abre = sql.indexOf('(');
  const cierra = sql.lastIndexOf(')');
  if(abre === -1 || cierra <= abre) return [];
  const cuerpo = sql.slice(abre + 1, cierra);

  const partes = [];
  let actual = '';
  let nivel = 0;
  let comilla = null;
  for(let i = 0; i < cuerpo.length; i++){
    const c = cuerpo[i];
    if(comilla){
      actual += c;
      if(c === comilla) comilla = null;
      continue;
    }
    if(c === '"' || c === "'" || c === '`'){ comilla = c; actual += c; continue; }
    if(c === '[' ){ comilla = ']'; actual += c; continue; }
    if(c === '('){ nivel++; actual += c; continue; }
    if(c === ')'){ nivel--; actual += c; continue; }
    if(c === ',' && nivel === 0){ partes.push(actual); actual = ''; continue; }
    actual += c;
  }
  if(actual.trim()) partes.push(actual);

  const cols = [];
  for(const p of partes){
    const t = p.trim();
    if(!t) continue;
    const primera = _primerIdentificador(t);
    if(primera === null) continue;
    if(_PALABRAS_NO_COLUMNA.has(primera.toLowerCase())) continue;
    cols.push(primera);
  }
  return cols;
}

/**
 * El nombre de la columna es el PRIMER identificador de la definición,
 * y puede venir entrecomillado con espacios dentro. Partir por espacio
 * lo rompía: `[Nombre Ref] VARCHAR(60)` daba la columna "[Nombre".
 * Devuelve null si la definición no empieza por un identificador.
 */
function _primerIdentificador(def){
  const c = def[0];
  const cierre = c === '[' ? ']' : ((c === '"' || c === "'" || c === '`') ? c : null);
  if(cierre){
    const fin = def.indexOf(cierre, 1);
    if(fin === -1) return null;
    return def.slice(1, fin);
  }
  const m = def.match(/^[^\s(,]+/);
  return m ? m[0] : null;
}

function _quitarComillas(s){
  const t = String(s).trim();
  if(t.length >= 2){
    const a = t[0], b = t[t.length - 1];
    if((a === '"' && b === '"') || (a === "'" && b === "'") || (a === '`' && b === '`') || (a === '[' && b === ']')){
      return t.slice(1, -1);
    }
  }
  return t;
}

/** Índice de la columna que es alias del rowid, o -1. */
function _indiceAliasRowid(sql, cols){
  const abre = sql.indexOf('(');
  if(abre === -1) return -1;
  const cuerpo = sql.slice(abre + 1);
  // Solo INTEGER PRIMARY KEY (esas dos palabras, en ese orden) es alias.
  // "INT PRIMARY KEY" o "INTEGER PRIMARY KEY DESC" no lo son.
  for(let i = 0; i < cols.length; i++){
    const re = new RegExp('(^|,)\\s*["\'`\\[]?' + cols[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
                          '["\'`\\]]?\\s+integer\\s+primary\\s+key(?!\\s+desc)', 'i');
    if(re.test(cuerpo)) return i;
  }
  return -1;
}

// ── Recorrido del árbol-B ────────────────────────────────────
// Tipos de página: 13 = hoja de tabla, 5 = interior de tabla.
// Índices (2 y 10) no se recorren: este lector no los necesita.

function _offsetPagina(db, num){
  return (num - 1) * db.tamanoPagina;
}

function _cabeceraPagina(db, num){
  const base = _offsetPagina(db, num);
  // La página 1 lleva los 100 bytes de cabecera del archivo delante.
  const inicio = num === 1 ? base + 100 : base;
  const tipo = db.vista.getUint8(inicio);
  const celdas = db.vista.getUint16(inicio + 3);
  const interior = (tipo === 5 || tipo === 2);
  const tamanoCab = interior ? 12 : 8;
  return {
    tipo, celdas, interior,
    punteros: inicio + tamanoCab,
    derecha: interior ? db.vista.getUint32(inicio + 8) : 0,
    base,
  };
}

function _filasDeArbol(db, raiz, nombreTabla, limite){
  const salida = [];
  const vistas = new Set();          // corta ciclos: una base corrupta no cuelga la app
  const pila = [raiz];
  while(pila.length){
    const num = pila.pop();
    if(!num || num < 1 || num > db.totalPaginas) continue;
    if(vistas.has(num)) continue;
    vistas.add(num);

    const cab = _cabeceraPagina(db, num);
    if(cab.tipo === 13){
      for(let i = 0; i < cab.celdas; i++){
        if(limite && salida.length >= limite) return salida;
        const off = db.vista.getUint16(cab.punteros + i * 2);
        salida.push(_celdaHoja(db, cab.base + off, nombreTabla));
      }
    }else if(cab.tipo === 5){
      // Se apilan al revés para salir en orden de rowid, que es el orden
      // natural del archivo y el que hace comparables dos lecturas.
      const hijos = [];
      for(let i = 0; i < cab.celdas; i++){
        const off = db.vista.getUint16(cab.punteros + i * 2);
        hijos.push(db.vista.getUint32(cab.base + off));
      }
      hijos.push(cab.derecha);
      for(let i = hijos.length - 1; i >= 0; i--) pila.push(hijos[i]);
    }
    // Cualquier otro tipo (índice, página libre) no aporta filas de tabla.
  }
  return salida;
}

function _contarArbol(db, raiz){
  let n = 0;
  const vistas = new Set();
  const pila = [raiz];
  while(pila.length){
    const num = pila.pop();
    if(!num || num < 1 || num > db.totalPaginas || vistas.has(num)) continue;
    vistas.add(num);
    const cab = _cabeceraPagina(db, num);
    if(cab.tipo === 13){ n += cab.celdas; }
    else if(cab.tipo === 5){
      for(let i = 0; i < cab.celdas; i++){
        const off = db.vista.getUint16(cab.punteros + i * 2);
        pila.push(db.vista.getUint32(cab.base + off));
      }
      pila.push(cab.derecha);
    }
  }
  return n;
}

/** Celda de hoja de tabla: [tamaño de carga][rowid][carga][desbordamiento?] */
function _celdaHoja(db, pos, nombreTabla){
  let p = pos;
  const [tamano, n1] = leerVarint(db.vista, p); p += n1;
  const [rowid, n2] = leerVarint(db.vista, p);  p += n2;
  const carga = _leerCarga(db, p, tamano, nombreTabla);
  return { rowid, valores: _registro(db, carga) };
}

/**
 * DESBORDAMIENTO. Si la carga no cabe en la página, una parte se queda
 * y el resto se encadena en páginas de desbordamiento. Las fórmulas son
 * del formato y no se pueden simplificar: X es el máximo local, M el
 * mínimo, y K decide si conviene guardar más en la propia página.
 *
 * Sin esto, un domicilio o una observación larga salen cortados sin
 * ningún error — que es exactamente el tipo de fallo que este proyecto
 * no se puede permitir.
 */
function _leerCarga(db, pos, tamano, nombreTabla){
  const U = db.util;
  const X = U - 35;
  if(tamano <= X){
    return db.bytes.subarray(pos, pos + tamano);
  }
  const M = Math.floor(((U - 12) * 32 / 255)) - 23;
  const K = M + ((tamano - M) % (U - 4));
  const local = (K <= X) ? K : M;

  const trozos = [db.bytes.subarray(pos, pos + local)];
  let restante = tamano - local;
  let siguiente = db.vista.getUint32(pos + local);
  const vistas = new Set();
  while(restante > 0 && siguiente){
    if(siguiente < 1 || siguiente > db.totalPaginas || vistas.has(siguiente)){
      throw new ErrorSQLite(
        `Cadena de desbordamiento rota en "${nombreTabla}". El archivo puede estar incompleto.`,
        {pagina: siguiente, restante});
    }
    vistas.add(siguiente);
    const base = _offsetPagina(db, siguiente);
    const cabe = Math.min(restante, U - 4);
    trozos.push(db.bytes.subarray(base + 4, base + 4 + cabe));
    restante -= cabe;
    siguiente = db.vista.getUint32(base);
  }
  if(restante > 0){
    throw new ErrorSQLite(
      `Faltan ${restante} bytes de una fila de "${nombreTabla}". El archivo está truncado.`,
      {restante});
  }
  const total = new Uint8Array(tamano);
  let o = 0;
  for(const t of trozos){ total.set(t, o); o += t.length; }
  return total;
}

/** Registro: [tamaño de la cabecera][tipos seriales…][valores…] */
function _registro(db, carga){
  const vista = new DataView(carga.buffer, carga.byteOffset, carga.byteLength);
  const [tamCab, n] = leerVarint(vista, 0);
  const tipos = [];
  let p = n;
  while(p < tamCab){
    const [t, m] = leerVarint(vista, p);
    tipos.push(t);
    p += m;
  }
  const valores = [];
  let d = tamCab;
  for(const t of tipos){
    if(t === 0){ valores.push(null); }
    else if(t >= 1 && t <= 4){ valores.push(leerEnteroBE(vista, d, t)); d += t; }
    else if(t === 5){ valores.push(leerEnteroBE(vista, d, 6)); d += 6; }
    else if(t === 6){
      const v = leerEnteroBE(vista, d, 8); d += 8;
      // Un entero de 8 bytes fuera del rango seguro se devolvería mal
      // redondeado. Se avisa en vez de entregar un número creíble y falso.
      valores.push(Math.abs(v) > MAX_SEGURO ? String(v) : v);
    }
    else if(t === 7){ valores.push(vista.getFloat64(d)); d += 8; }
    else if(t === 8){ valores.push(0); }
    else if(t === 9){ valores.push(1); }
    else if(t >= 12 && t % 2 === 0){
      const len = (t - 12) / 2;
      valores.push(carga.subarray(d, d + len));
      d += len;
    }
    else if(t >= 13 && t % 2 === 1){
      const len = (t - 13) / 2;
      valores.push(db.texto.decode(carga.subarray(d, d + len)));
      d += len;
    }
    else { valores.push(null); }   // 10 y 11 están reservados
  }
  return valores;
}

export { ErrorSQLite };
