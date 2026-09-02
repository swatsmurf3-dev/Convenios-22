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

// =====================================================================
// LO QUE SIGUE NACIO DE LA REVISION DE v324. Las tres son INTERFERENCIAS:
// el bloque estaba bien por dentro y rompia cosas de al lado.
// =====================================================================

const P = (o = {}) => construirSystemPromptV2IA({
  etapaObj: o.etapa || SITUACIONES_V2[0], tonoObj: TONOS_IA[0],
  solucionObj: SOLUCIONES_IA[0], extensionInstr: o.ext || '3 a 5 líneas',
  horaLimiteLinea: '', nombreGestor: 'Angel Ubaldo', firmaTelLinea: o.tel || '',
  incluirMonto: !!o.monto, perfilPago: null, bloqueConsecuencias: '',
  bloqueAvance: '', bloqueNoRepetir: '', bloqueMisMensajes: o.mem || '',
  bloqueContexto: o.nota ? construirBloqueContextoIA(o.nota) : '',
  oferta: o.oferta || '', cierreInstr: '', relacion: o.rel || 'deudor',
  sinCuenta: !!o.sinCuenta
});

console.log('\n── G · la nota y la [LEY] no se contradicen sobre si ya le escribiste ──');
// `primerContacto` sale de la memoria del telefono, que esta vacia en
// mas casos de los que parece. Sin esto, la [LEY] afirmaba "es la
// primera vez que le escribes" contra una nota que decia lo contrario
// -- y la [LEY] es la seccion mas tajante del prompt, o sea que ganaba
// la equivocada justo en el caso para el que se hizo el campo.
const IDENT = [
  ['memoria vacía · sin nota', {}, /es la primera vez que le escribes/],
  ['memoria vacía · nota que no es silencio', { nota: 'me dijo que cobra el viernes' }, /es la primera vez que le escribes/],
  ['memoria vacía · nota de SILENCIO', { nota: 'no me ha contestado, van 3' }, /ya le escribiste antes y no ha contestado/],
  ['memoria llena · sin nota', { mem: '(anterior)' }, /El número de cliente NO se escribe/],
  ['memoria llena · nota de SILENCIO', { mem: '(anterior)', nota: 'no me ha contestado, van 3' }, /El número de cliente NO se escribe/],
  ['notificación · nota de SILENCIO', { etapa: SITUACIONES_V2[2], nota: 'no contesta nunca' }, /en la primera frase del cuerpo/],
];
for (const [t, o, esperado] of IDENT) {
  const p = P(o);
  const choque = /es la primera vez que le escribes/.test(p) && p.includes(MARCA_SILENCIO);
  marca(esperado.test(p) && !choque, t + (choque ? ' — ¡CHOQUE! afirma primera vez y que ya escribiste' : ''));
}
marca(!/El número de cliente/.test(P({ sinCuenta: true, nota: 'no contesta nunca' })),
  'sinCuenta · nota de SILENCIO — no nombra un número que no tiene');

console.log('\n── H · el recado NO recibe el bloque escrito para el deudor ──');
// Cada linea del bloque de cobranza apunta a la persona equivocada en un
// recado: quien lee es la referencia, no debe nada, y hablarle de pagos
// o de que alguien no contesta es justo lo que no puede pasar.
const rec = P({ rel: 'referencia', tel: '81 1234 5678', nota: 'no me contesta el cliente, van 3' });
marca(!rec.includes(MARCA_SILENCIO), 'no lleva el trato del silencio');
marca(!rec.includes('LO QUE EL GESTOR SABE DE ESTE CASO'), 'no lleva la cabecera de cobranza');
marca(rec.includes('LO QUE EL GESTOR ANOTÓ DEL CASO'), 'lleva la cabecera propia del recado');
marca(rec.includes('no me contesta el cliente, van 3'), 'la nota sigue llegando como evidencia, no se tira');
marca(rec.includes('<CONTENIDO_NO_CONFIABLE'), 'conserva el envoltorio de aislamiento');
for (const prohibido of ['BÁJALE EL COSTO', 'MANDA SOBRE EL ÁNGULO', 'DA POR HECHO QUE NO LEYÓ'])
  marca(!rec.includes(prohibido), `sin la orden de cobranza «${prohibido}…»`);

console.log('\n── I · la oferta del PAX y la nota no se pelean el mismo mensaje ──');
// Las dos mandan, pero sobre ejes distintos: la oferta sobre QUÉ se
// ofrece y con qué cifras, la nota sobre POR DÓNDE entras. Sin decirlo,
// en «corto» las dos reclamaban ser el mensaje entero.
const conOferta = P({ ext: '2 a 3 líneas', monto: true, oferta: 'liq 2500 desc 40%', nota: 'no me ha contestado, van 3' });
marca(conOferta.includes('ella manda sobre QUÉ se ofrece'), 'el reparto de ejes está escrito en el prompt');
marca(!/es lo único que lo distingue de cualquier otro/.test(conOferta),
  'la nota ya no reclama ser el mensaje corto entero');
marca(!/no lo compromete a una cantidad/.test(conOferta),
  'la nota ya no dice «no te compromete a una cantidad» junto a una cifra autorizada');

console.log(`\n════ PROBLEMAS: ${problemas} ════\n`);
process.exit(problemas ? 1 : 0);
