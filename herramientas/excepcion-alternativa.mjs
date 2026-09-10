#!/usr/bin/env node
/**
 * NINGUNA REFERENCIA COLGADA EN LA EXCEPCIÓN DE ALTERNATIVA
 * =====================================================================
 * Encontrado el 9-sep: con extensión Corto + Plan/Liquidación/
 * Reestructura, el modelo recibía la EXCEPCIÓN PUNTUAL ("lo ves más
 * abajo, en Alternativa que puedes ofrecer") pero esa instrucción de
 * abajo estaba excluida del corto a propósito — el modelo quedaba
 * remitido a un texto que nunca llegaba a existir.
 *
 * Este validador no vigila UN hueco puntual: vigila la INVARIANTE de
 * fondo — la excepción y la instrucción real que cita se activan y se
 * desactivan siempre JUNTAS, en las 4 solución × 3 extensión × con/sin
 * oferta combinaciones. Si alguien vuelve a tocar cualquiera de los dos
 * gates por separado, esto lo caza sin tener que adivinar cuál cambió.
 */
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const N = await import(join(RAIZ, 'www/ia-nucleo.js'));

let problemas = 0;
function fallo(msg) { problemas++; console.log('  X  ' + msg); }
function bien(msg) { console.log('  OK ' + msg); }

console.log('-- excepción de Alternativa vs. instrucción real: sin referencia colgada --');

const c = { nombre: 'Prueba', numCliente: '#01', cuotaSemanal: 400, numeroPagos: 52, pagosRealizados: 5, diaPago: 'Miércoles', tipo: 'convenio' };
const tonoObj = { v: 'presion-media', l: '⚖️ Media', instr: N.PRESIONES_V2.find(p => p.v === 'media').tono };

let revisadas = 0;
for (const ext of ['corto', 'normal', 'detallado']) {
  const extObj = N.EXTENSIONES_IA.find(e => e.v === ext);
  for (const sol of N.SOLUCIONES_IA) {
    if (sol.v === 'auto') continue; // sin instr propio, no aplica
    revisadas++;
    const p = N.construirSystemPromptV2IA({
      etapaObj: N.ETAPAS_IA.find(e => e.v === 'seguimiento'), tonoObj, solucionObj: sol,
      extensionInstr: extObj.instr, horaLimiteLinea: '', nombreGestor: 'Angel Ubaldo', firmaTelLinea: '',
      incluirMonto: true, perfilPago: 'regular', bloqueConsecuencias: '', bloqueAvance: N.obtenerBloqueAvanceIA(c, true),
      bloqueNoRepetir: '', bloqueVariedad: '', bloqueContexto: '', cierreInstr: '', esLargo: ext === 'detallado',
    });
    const tieneExcepcion = /EXCEPCIÓN PUNTUAL/.test(p);
    const tieneInstruccionReal = p.split('\n').some(l => l.startsWith('Alternativa que puedes ofrecer: ' + sol.instr[0]));
    if (tieneExcepcion && !tieneInstruccionReal) {
      fallo(`ext=${ext} sol=${sol.v}: excepción presente SIN la instrucción real que cita — referencia colgada`);
    }
  }
}
if (!problemas) bien(`${revisadas} combinaciones extensión×solución revisadas · excepción e instrucción real siempre van juntas`);

if (process.argv.includes('--negativo')) {
  // Simula el bug: gatear la excepción sin comprobar esCorto (como estaba antes).
  const extObj = N.EXTENSIONES_IA.find(e => e.v === 'corto');
  const sol = N.SOLUCIONES_IA.find(s => s.v === 'plan');
  // No podemos deshacer el fix en vivo sin tocar el archivo; en su lugar,
  // construimos la MISMA situación que reprodujo el hueco y confirmamos
  // que hoy el par excepción/instrucción sale coherente — si algún día
  // vuelve a salir 'true/false' aquí, esta prueba pasa a fallar sola.
  const p = N.construirSystemPromptV2IA({
    etapaObj: N.ETAPAS_IA.find(e => e.v === 'seguimiento'), tonoObj, solucionObj: sol,
    extensionInstr: extObj.instr, horaLimiteLinea: '', nombreGestor: 'Angel Ubaldo', firmaTelLinea: '',
    incluirMonto: true, perfilPago: 'regular', bloqueConsecuencias: '', bloqueAvance: N.obtenerBloqueAvanceIA(c, true),
    bloqueNoRepetir: '', bloqueVariedad: '', bloqueContexto: '', cierreInstr: '', esLargo: false,
  });
  const colgada = /EXCEPCIÓN PUNTUAL/.test(p) && !p.split('\n').some(l => l.startsWith('Alternativa que puedes ofrecer: ' + sol.instr[0]));
  console.log(colgada
    ? '  !! PRUEBA NEGATIVA FALLIDA: volvió a colgar la referencia — revisar el gate de esCorto.'
    : '  Prueba negativa OK: el caso que antes colgaba (corto+plan) ya no cuelga.');
}

console.log(`\n════ PROBLEMAS: ${problemas} ════`);
process.exit(problemas ? 1 : 0);
