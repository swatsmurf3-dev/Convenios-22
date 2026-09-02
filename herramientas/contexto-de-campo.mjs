#!/usr/bin/env node
// ---------------------------------------------------------------------
// contexto-de-campo.mjs - que la nota del gestor llegue, y que llegue
// con el trato que le toca.
//
// POR QUE EXISTE. El campo se llenaba y el mensaje salia igual. Ninguna
// herramienta lo veia porque ninguna miraba este bloque: invariantes
// prueba combinaciones de chips, auditar-prompts mira los pools
// rotativos, y la nota de campo no es ni una cosa ni la otra.
//
// Y hay una trampa propia que solo se caza midiendo. vetoTercerosV2
// enciende el limite de terceros pasando un regex sobre TODO el bloque
// de contexto, instrucciones incluidas. Si en la prosa de las
// instrucciones se cuela una de sus palabras -vecin, espos, herman,
// jefe, referenc...- el veto se enciende en CADA mensaje que traiga
// nota, sin que nadie escriba nada sobre un tercero. Compila, no da
// error y solo se nota leyendo prompts a mano.
//
// QUE MIDE
//   A - la familia del silencio se detecta donde toca
//   B - y NO se detecta donde no toca
//   C - la prosa del bloque no enciende sola el veto de terceros
//   D - un tercero de verdad lo sigue encendiendo
//   E - la nota llega entera al prompt por los DOS caminos del telefono
//   F - el bloque no dicta frases listas para copiar
// ---------------------------------------------------------------------
import { construirBloqueContextoIA, vetoTercerosV2,
         construirSystemPromptV2IA, SITUACIONES_V2,
         SOLUCIONES_IA, TONOS_IA } from '../www/ia-nucleo.js';

let problemas = 0;
const marca = (ok, txt) => { if (!ok) problemas++; console.log((ok ? '  ✓ ' : '  ✗ ') + txt); };

const MARCA_SILENCIO = 'YA LE ESCRIBISTE Y NO CONTESTÓ';

// Como lo teclea un gestor de pie en la calle: sin acentos, abreviado,
// a medias. Ninguna de estas esta redactada para pasar la prueba.
const SILENCIO = [
  'El cliente no responde mensajes nunca',
  'le mande mensajes ayer pero no contesto',
  'lleva varios mensajes sin contestar',
  'no me ha contestado desde el lunes',
  'no ha visto los mensajes',
  'no lee los mensajes, le marque y nada',
  'me deja en visto',
  '3 mensajes sin respuesta',
  'no abre los mensajes',
  'no atiende el telefono',
  'nunca contesta',
  'ignora los mensajes',
  'no da respuesta',
  'no ha leído nada',
  'sin responder desde hace dos semanas',
];

// El reves: aqui SI hubo respuesta, o la nota va de otra cosa. Un falso
// positivo aqui le quita al mensaje la identificacion de primer
// contacto a alguien que si es primer contacto.
const HABLO = [
  'me dijo que cobra el viernes',
  'el cliente contesta que va a pagar el sabado',
  'ya me respondio, dice que el jueves',
  'es la tercera visita',
  'me contesto que anda fuera',
  'pidio que le llamara en la tarde',
  'dice que ya pago, trae comprobante',
  'no tiene para el pago completo pero abona algo',
];

console.log('\n── A · se enciende con la familia del silencio ──');
for (const n of SILENCIO)
  marca(construirBloqueContextoIA(n).includes(MARCA_SILENCIO), n);

console.log('\n── B · y NO se enciende cuando la persona sí habló ──');
for (const n of HABLO)
  marca(!construirBloqueContextoIA(n).includes(MARCA_SILENCIO), n);

console.log('\n── C · la prosa del bloque no enciende sola el veto de terceros ──');
let falsos = 0;
for (const n of [...SILENCIO, ...HABLO]) {
  const v = vetoTercerosV2({ situacion: {}, contexto: construirBloqueContextoIA(n), relacion: 'deudor' });
  if (v) { falsos++; console.log('  ✗ falso veto con: ' + n); }
}
marca(falsos === 0, `ninguno de ${SILENCIO.length + HABLO.length} lo enciende por la prosa`);

console.log('\n── D · un tercero de verdad lo sigue encendiendo ──');
for (const n of ['su esposa dice que no vive ahi', 'me atendió la vecina', 'me lo dijo su hermano'])
  marca(!!vetoTercerosV2({ situacion: {}, contexto: construirBloqueContextoIA(n), relacion: 'deudor' }), n);

console.log('\n── E · la nota llega entera al prompt, en todas las situaciones ──');
const NOTA = 'no contesto los de ayer, cobra los viernes';
for (const sit of SITUACIONES_V2) {
  const p = construirSystemPromptV2IA({
    etapaObj: sit, tonoObj: TONOS_IA[0], solucionObj: SOLUCIONES_IA[0],
    extensionInstr: '3 a 5 líneas', horaLimiteLinea: '',
    nombreGestor: 'Angel Ubaldo', firmaTelLinea: '', incluirMonto: false,
    perfilPago: null, bloqueConsecuencias: '', bloqueAvance: '',
    bloqueNoRepetir: '', bloqueContexto: construirBloqueContextoIA(NOTA),
    cierreInstr: '', relacion: 'deudor'
  });
  marca(p.includes(NOTA) && p.includes(MARCA_SILENCIO), `${sit.v} — la nota y el trato del silencio están en el prompt`);
}

console.log('\n── F · el bloque describe movimientos, no dicta frases ──');
// Una frase entre comillas dentro de una instruccion sale copiada
// caracter por caracter. Es la leccion mas cara del proyecto, y aqui
// pesa el doble: este bloque entra en cada mensaje al mismo cliente.
const cuerpo = construirBloqueContextoIA(SILENCIO[0])
  .split('<CONTENIDO_NO_CONFIABLE')[0];          // solo las instrucciones
const entreComillas = [...cuerpo.matchAll(/[«"“]([^»"”]{12,})[»"”]/g)].map(m => m[1]);
marca(entreComillas.length === 0,
  entreComillas.length ? 'frases dictadas: ' + entreComillas.join(' | ') : 'ninguna frase lista para copiar');

console.log(`\n════ PROBLEMAS: ${problemas} ════\n`);
process.exit(problemas ? 1 : 0);
