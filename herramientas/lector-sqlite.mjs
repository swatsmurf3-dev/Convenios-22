// ═══════════════════════════════════════════════════════════════
// herramientas/lector-sqlite.mjs — El lector contra SQLite de verdad
//
// POR QUÉ EXISTE. `www/lector-sqlite.js` recorre el formato binario de
// SQLite a mano. Un fallo ahí no se ve como un error: se ve como un
// domicilio cortado, una tabla con la mitad de las filas o un monto
// distinto. Nada de eso levanta una excepción y nada de eso lo caza
// `node --check`.
//
// CÓMO SE PRUEBA. Las bases de `pruebas/bases/*.db` las genera el propio
// SQLite desde Python, y `pruebas/verdad.json` es lo que ese mismo
// SQLite devuelve al leerlas. El validador compara fila por fila y
// columna por columna. No es una prueba escrita a mano contra lo que yo
// creo que dice el formato: es contra lo que hace la implementación de
// referencia.
//
// Los seis casos cubren, cada uno, un fallo que sí puede pasar con el
// archivo del banco:
//   tipos     · acentos, ñ, comillas dentro del texto, NULL, REAL, BLOB
//   muchas    · 6.000 filas en páginas de 512 → árbol con interiores
//   desborde  · textos de 100 KB → cadenas de desbordamiento
//   alias     · INTEGER PRIMARY KEY, columnas entre comillas, CONSTRAINT
//   grande    · página de 64 KB y una tabla vacía
//   respaldo  · la forma del respaldo real, con índice y vista de por medio
//
// Uso:  node herramientas/lector-sqlite.mjs [carpeta-de-pruebas]
// ═══════════════════════════════════════════════════════════════
import fs from 'node:fs';
import path from 'node:path';
import { abrirSQLite } from '../www/lector-sqlite.js';

const RAIZ = process.argv[2] || '/home/claude/pruebas';
const VERDAD = path.join(RAIZ, 'verdad.json');

if(!fs.existsSync(VERDAD)){
  console.log('SALTADO: no hay ' + VERDAD + ' (las bases de prueba se generan con pruebas/generar.py).');
  process.exit(0);
}

const verdad = JSON.parse(fs.readFileSync(VERDAD, 'utf8'));
let fallos = 0, comprobaciones = 0;

const b64 = u8 => Buffer.from(u8).toString('base64');

function igual(a, b){
  if(a === null || a === undefined) return b === null || b === undefined;
  if(b && typeof b === 'object' && b._blob !== undefined){
    if(!(a instanceof Uint8Array)) return false;
    return b64(a) === b._blob;
  }
  if(typeof b === 'number' && typeof a === 'number'){
    return Math.abs(a - b) < 1e-9 || a === b;
  }
  return a === b;
}

function mal(caso, texto){
  fallos++;
  console.log(`  ✗ [${caso}] ${texto}`);
}

for(const [caso, esperado] of Object.entries(verdad)){
  const ruta = path.join(RAIZ, 'bases', esperado.archivo);
  if(!fs.existsSync(ruta)){ mal(caso, 'falta ' + ruta); continue; }
  const bytes = new Uint8Array(fs.readFileSync(ruta));

  let db;
  try{ db = abrirSQLite(bytes); }
  catch(e){ mal(caso, 'no abrió: ' + e.message); continue; }

  const info = db.info();
  const tablasLeidas = db.tablas();

  for(const [tabla, ref] of Object.entries(esperado.tablas)){
    comprobaciones++;
    if(!tablasLeidas.includes(tabla)){ mal(caso, `no encontró la tabla "${tabla}" (vio: ${tablasLeidas.join(', ')})`); continue; }

    const cols = db.columnas(tabla);
    if(JSON.stringify(cols) !== JSON.stringify(ref.columnas)){
      mal(caso, `columnas de "${tabla}": leyó [${cols}] y son [${ref.columnas}]`);
      continue;
    }

    let filas;
    try{ filas = db.filas(tabla); }
    catch(e){ mal(caso, `filas de "${tabla}": ${e.message}`); continue; }

    if(filas.length !== ref.filas.length){
      mal(caso, `"${tabla}": leyó ${filas.length} filas y son ${ref.filas.length}`);
      continue;
    }
    if(db.cuantas(tabla) !== ref.filas.length){
      mal(caso, `"${tabla}": cuantas() dice ${db.cuantas(tabla)} y son ${ref.filas.length}`);
    }

    let difs = 0;
    for(let i = 0; i < filas.length; i++){
      for(const c of ref.columnas){
        if(!igual(filas[i][c], ref.filas[i][c])){
          if(difs < 3){
            const v = filas[i][c], e = ref.filas[i][c];
            const corto = x => (typeof x === 'string' && x.length > 40) ? x.slice(0,40)+`…(${x.length})` : String(x);
            mal(caso, `"${tabla}" fila ${i} col ${c}: leyó ${corto(v)} y es ${corto(e && e._blob ? '<blob>' : e)}`);
          }
          difs++;
        }
      }
    }
    if(difs > 3) console.log(`      …y ${difs - 3} diferencias más en "${tabla}"`);
    if(difs === 0) console.log(`  ✓ ${caso}/${tabla}: ${filas.length} filas · ${cols.length} col · página ${info.tamanoPagina} · ${info.codificacion}`);
  }

  // El límite tiene que cortar de verdad, no leer todo y recortar al final.
  const alguna = Object.keys(esperado.tablas).find(t => esperado.tablas[t].filas.length > 3);
  if(alguna){
    comprobaciones++;
    const cortadas = db.filas(alguna, 3);
    if(cortadas.length !== 3) mal(caso, `límite: pidió 3 de "${alguna}" y devolvió ${cortadas.length}`);
  }
}

// Archivos que NO son bases: tienen que decirlo, no reventar de cualquier forma.
comprobaciones++;
try{
  abrirSQLite(new Uint8Array([0x50,0x4b,0x03,0x04, ...new Array(200).fill(0)]));
  mal('basura', 'aceptó un ZIP como base de datos');
}catch(e){
  if(!/no es una base de datos/i.test(e.message)) mal('basura', 'mensaje poco claro: ' + e.message);
}
comprobaciones++;
try{
  abrirSQLite(new Uint8Array([1,2,3]));
  mal('corto', 'aceptó tres bytes como base de datos');
}catch(e){
  if(!/demasiado corto/i.test(e.message)) mal('corto', 'mensaje poco claro: ' + e.message);
}

console.log('');
if(fallos){
  console.log(`✗ lector-sqlite: ${fallos} problema(s) en ${comprobaciones} comprobaciones.`);
  process.exit(1);
}
console.log(`✓ lector-sqlite: ${comprobaciones} comprobaciones, todo coincide con SQLite.`);
