#!/usr/bin/env node
/**
 * claves-de-campo.mjs — la clave de un campo del panel es literal, punto
 *
 * DE DÓNDE SALE. Al escribir el panel de agrupar zonas se puso una fila
 * de chips por grupo, con `clave:'grpG_' + g.nombre`. Compila, corre y
 * se ve bien con las colonias de prueba. Con las de verdad:
 *
 *   · `Praderas de la Victoria` y `Praderas de Victoria` no son la
 *     misma colonia pero pueden acabar con la misma clave.
 *   · un nombre con apóstrofo —`Villa D'Este`— parte la cadena en el
 *     JSON que viaja a la hoja nativa.
 *   · dos campos con la misma clave: el segundo pisa al primero al
 *     leer el valor, y no da error, da un campo que no responde.
 *
 * Y ADEMÁS ROMPE LAS HERRAMIENTAS. `variedad-real.mjs` recorre los
 * campos por expresión regular para saber qué chips hay en pantalla. Una
 * clave construida le llega cortada en el prefijo, así que audita un
 * campo que no existe y deja de auditar los que sí.
 *
 * QUÉ EXIGE. En cualquier descriptor de campo —`{tipo:…, clave:…}`— la
 * clave tiene que ser una cadena literal de una pieza: nada de `+`,
 * nada de plantillas con `${}`, nada de variables.
 *
 * Uso:  node herramientas/claves-de-campo.mjs
 */

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const WWW = join(dirname(fileURLToPath(import.meta.url)), '..', 'www');

// EL ALCANCE, ACOTADO A PROPOSITO. Solo los DESCRIPTORES DE CAMPO del
// panel: objetos literales que llevan `tipo:'algo'`. `clave:` a secas
// se usa en todo el proyecto para la clave de Firebase de un cliente o
// de una fila, y ahi construirla es lo correcto. Un validador que marca
// esos avisa en falso doscientas veces, y eso ensena a ignorarlo.
const OBJETO = /\{[^{}]*\}/g;
const TIPO = /\btipo\s*:\s*('[^']+'|"[^"]+")/;
const CLAVE = /\b(clave|claveBorrar)\s*:\s*([^,}\n]+)/g;
const LITERAL = /^\s*'[^']*'\s*$|^\s*"[^"]*"\s*$/;

function revisar(texto, archivo){
  const malos = [];
  const lineas = texto.split('\n');
  for(const obj of texto.matchAll(OBJETO)){
    if(!TIPO.test(obj[0])) continue;
    for(const m of obj[0].matchAll(CLAVE)){
      const crudo = m[2];
      if(LITERAL.test(crudo)) continue;
      const linea = texto.slice(0, obj.index + m.index).split('\n').length;
      malos.push({archivo, linea, que:m[1], crudo:crudo.trim(), texto:(lineas[linea-1]||'').trim()});
    }
  }
  // LA PLANTILLA SE BUSCA APARTE, y no es un remiendo: `clave:`grp_${x}``
  // mete llaves DENTRO del objeto, asi que el barrido de objetos de
  // arriba —que exige que no las haya— nunca lo alcanza. Es justo el
  // caso mas facil de escribir sin pensarlo, asi que se caza directo.
  for(const m of texto.matchAll(/\b(clave|claveBorrar)\s*:\s*`/g)){
    const linea = texto.slice(0, m.index).split('\n').length;
    malos.push({archivo, linea, que:m[1], crudo:'plantilla con acento grave',
                texto:(lineas[linea-1]||'').trim()});
  }
  return malos;
}

// Prueba negativa: la herramienta tiene que fallar sobre el código roto.
// Un validador que nunca se ha visto decir que no, no es un validador.
const ROTO = "campos.push({tipo:'chips', clave:'grpG_' + g.nombre, opciones:[]});";
const BUENO = "campos.push({tipo:'chips', clave:'grpAbsorbidas', opciones:[]});";
const PLANTILLA = 'campos.push({tipo:"chips", clave:`grp_${g.nombre}`, opciones:[]});';

let problemas = 0;
console.log('\n  PRUEBA NEGATIVA\n');
const n1 = revisar(ROTO, '(prueba)');
console.log(n1.length ? `  ✓ caza la concatenación: ${n1[0].crudo}` : '  ✗ NO caza la concatenación');
if(!n1.length) problemas++;
const n2 = revisar(PLANTILLA, '(prueba)');
console.log(n2.length ? `  ✓ caza la plantilla: ${n2[0].crudo}` : '  ✗ NO caza la plantilla');
if(!n2.length) problemas++;
const n3 = revisar(BUENO, '(prueba)');
console.log(!n3.length ? '  ✓ deja pasar la clave literal' : '  ✗ marca en falso una clave literal');
if(n3.length) problemas++;

console.log('\n  ARCHIVOS\n');
const archivos = readdirSync(WWW).filter(f => f.endsWith('.js') || f.endsWith('.html'));
let campos = 0;
for(const f of archivos){
  const texto = readFileSync(join(WWW, f), 'utf8');
  let cuantos = 0;
  for(const obj of texto.matchAll(OBJETO)){
    if(!TIPO.test(obj[0])) continue;
    cuantos += [...obj[0].matchAll(/\bclave\s*:/g)].length;
  }
  if(!cuantos) continue;
  campos += cuantos;
  const malos = revisar(texto, f);
  if(!malos.length){ console.log(`  ✓ ${f.padEnd(24)} ${cuantos} clave(s)`); continue; }
  console.log(`  ✗ ${f.padEnd(24)} ${malos.length} construida(s) de ${cuantos}`);
  for(const m of malos) console.log(`      línea ${m.linea}: ${m.que} = ${m.crudo}\n        ${m.texto}`);
  problemas += malos.length;
}

console.log(`\n  ${campos} claves de campo revisadas\n`);
console.log(`════ PROBLEMAS: ${problemas} ════\n`);
process.exit(problemas ? 1 : 0);
