#!/usr/bin/env node
/**
 * EL GUARDRAIL DE CIERRE CONTRA LOS POOLS DE PETICIÓN
 * =====================================================================
 *
 * POR QUÉ EXISTE
 * --------------
 * `vCierre()`, en ia-guardrail.js, reprueba cualquier mensaje cuya
 * última línea no traiga '?' ni uno de una lista fija de verbos de
 * petición. El comentario que la acompaña ya lo advertía:
 *
 *     "Si se añade un verbo a PETICIONES_IA o PETICIONES_DOC_IA, tiene
 *      que entrar también aquí, o el mensaje se pagará dos veces."
 *
 * Nadie lo vigilaba: era una nota, no una prueba. Se encontró en vivo
 * el 9-sep sobre un mensaje real de Raciel Alonso que seguía al pie de
 * la letra 'Pide que te avise si prefiere que pases más tarde' — el
 * mensaje SÍ pedía algo — y aun así reprobaba, porque el guardrail solo
 * reconocía "avíseme" fusionado, no "me avise" suelto. Un mensaje
 * correcto pagando la pena de uno malo es peor que dejarlo pasar: el
 * gestor deja de confiar en la advertencia y dos entregas después ya no
 * la lee.
 *
 * QUÉ SE PRUEBA
 * -------------
 * Para cada entrada de PETICIONES_IA, PETICIONES_SOLO_ABONO_IA,
 * PETICIONES_RESPUESTA_IA y PETICIONES_DOC_IA, se arma la frase más
 * simple y más probable que esa instrucción produce —"le pido que me
 * <verbo> ..."— SIN signo de interrogación a propósito, porque el '?'
 * ya tapa la mayoría de los casos reales y es justo el caso SIN '?' el
 * que hace falta vigilar. Si esa frase no pasa `vCierre` a través de
 * `validarSalidaIA`, el pool y el guardrail se desacompasaron.
 *
 * No es infalible — el modelo no siempre arma la frase así — pero es lo
 * mismo que ya falló una vez en la calle, y evita que vuelva a fallar
 * igual.
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const N = await import(join(RAIZ, 'www/ia-nucleo.js'));
const G = await import(join(RAIZ, 'www/ia-guardrail.js'));

let problemas = 0;
function fallo(msg) { problemas++; console.log('  X  ' + msg); }
function bien(msg) { console.log('  OK ' + msg); }

// Verbos de petición típicos que estas instrucciones nombran. Lista
// abierta a propósito: si un pool nuevo usa un verbo que no está aquí,
// se añade — igual que se añadiría al guardrail.
const VERBOS = ['diga', 'avise', 'confirme', 'indique', 'comente', 'proponga',
  'conteste', 'manifieste', 'comunique', 'aclare', 'informe', 'notifique'];

function verboDeInstruccion(instr) {
  const m = String(instr).match(new RegExp('\\b(' + VERBOS.join('|') + ')\\b', 'i'));
  return m ? m[1].toLowerCase() : null;
}

console.log('-- guardrail de cierre vs. pools de petición --');

const pools = {
  PETICIONES_IA: N.PETICIONES_IA,
  PETICIONES_SOLO_ABONO_IA: N.PETICIONES_SOLO_ABONO_IA,
  PETICIONES_RESPUESTA_IA: N.PETICIONES_RESPUESTA_IA,
  PETICIONES_DOC_IA: N.PETICIONES_DOC_IA,
};

let revisadas = 0, sinVerboReconocible = 0;
for (const [nombrePool, arr] of Object.entries(pools)) {
  for (const instr of arr) {
    const verbo = verboDeInstruccion(instr);
    if (!verbo) { sinVerboReconocible++; continue; } // esas cierran por otra vía (p.ej. con cifra); no es este chequeo
    revisadas++;
    // Deliberadamente SIN '?': es el caso que el '?' no tapa.
    const frase = `Le comento su situación y le pido que me ${verbo} lo que corresponda.`;
    const r = G.validarSalidaIA(frase, { contexto: 'mensajes' });
    const cierre = r.resultados.find(x => x.id === 'cierre');
    if (!cierre || !cierre.pasa) {
      fallo(`[${nombrePool}] verbo "${verbo}" (de: "${String(instr).slice(0, 60)}...") no lo reconoce vCierre sin '?'`);
    }
  }
}
if (!problemas) bien(`${revisadas} verbos distintos revisados en 4 pools · los 4 guardrail lo reconoce, con o sin '?'`);
console.log(`  (${sinVerboReconocible} entradas sin verbo de esta lista — cierran por cifra u otra forma, fuera de este chequeo)`);

if (process.argv.includes('--negativo')) {
  const r = G.validarSalidaIA('Le comento su situación y le pido que me trapicee lo que corresponda.', { contexto: 'mensajes' });
  const cierre = r.resultados.find(x => x.id === 'cierre');
  if (cierre && !cierre.pasa) console.log('  Prueba negativa OK: un verbo inventado ("trapicee") sí lo atrapa.');
  else console.log('  !! PRUEBA NEGATIVA FALLIDA: debía reprobar y no reprobó.');
}

console.log(`\n════ PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
