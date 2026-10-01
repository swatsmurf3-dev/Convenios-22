// Arma la página «¿Cuál mandarías?» de una ronda de opciones del
// PLAN-MENSAJES.md: varios mensajes para el mismo cliente, en desorden por
// caso, con lo que cambia entre ellos marcado.
//   medidas   ronda 5: el mismo mensaje en tres largos; escoge uno
//   enfoques  ronda 6 y 7: tres formas de pedir el abono; marca los que sirven
//   estilos   ronda 8: el modelo escribe con trato; caja para dictar y para un mensaje real
//   cercanos  ronda 9: tres versiones del cercano (el que ganó en la 8)
//   aprobados ronda 10: el detallado contra dos muestras escritas desde sus aprobados
//   orden     ronda 11: dónde va el monto (al principio, después del trato, sin monto)
//   suyo      ronda 12: el mensaje que escribió Angel y dos con otras palabras
//   gestor    ronda 13: el prompt del gestor, el mismo cliente tres días seguidos
//
// Uso: node herramientas/rondas-mensajes/armar-pagina-opciones.mjs <medidas|enfoques|estilos|cercanos|aprobados|orden|suyo|gestor> <pares.json> <ronda> <etiqueta> <salida.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANGULOS } from '../prompt-gestor.mjs';

const TIPOS = {
  medidas: {
    varias: false,
    sub: 'El mismo mensaje en tres medidas, de la más corta a la más completa, en desorden. Lo que cambia entre uno y otro va «marcado». Toca el que mandarías y di por qué. Si ninguno sirve, usa «Lo corrijo yo» y déjalo como tú lo mandarías.',
    versiones: [
      { v: 'corto', nombre: 'Ganó el más corto' },
      { v: 'conTrato', nombre: 'Ganó el de trato' },
      { v: 'conRazon', nombre: 'Ganó el de trato y razón' },
    ],
  },
  enfoques: {
    varias: true,
    sub: 'Tres formas distintas de pedir el abono al mismo cliente, en desorden. La entrada y la presentación son las que escogiste; lo que cambia entre una y otra va «marcado». Toca «Lo mandaría» en todas las que mandarías tal cual (una, dos o las tres) y di por qué. Si ninguna sirve, usa «Lo corrijo yo» y déjala como tú la mandarías.',
    versiones: [
      { v: 'visita', nombre: 'Pasar a una hora' },
      { v: 'conserva', nombre: 'Por qué le conviene' },
      { v: 'apoyo', nombre: 'Con cuánto puede hoy' },
    ],
  },
  estilos: {
    varias: true, dictar: true, pedirEjemplo: true,
    sub: 'Tres mensajes para el mismo cliente, en desorden. La entrada, la presentación y el monto son los tuyos; lo demás lo escribió el modelo con trato, distinto cada vez (va «marcado»). Toca «Lo mandaría» en todos los que mandarías tal cual. Lo que más ayuda: en «Así se lo mandaría yo», díctalo como tú se lo mandarías a ese cliente.',
    versiones: [
      { v: 'cercano', nombre: 'Cercano' },
      { v: 'comprensivo', nombre: 'Comprensivo' },
      { v: 'horario', nombre: 'A la hora que diga' },
    ],
  },
  cercanos: {
    varias: true, dictar: true, pedirEjemplo: true,
    sub: 'Tres versiones del estilo que te gustó en la ronda 8 (el cercano), en desorden. La entrada, la presentación y el monto son los tuyos; lo demás cambia en cada mensaje (va «marcado»). Toca «Lo mandaría» en todos los que mandarías tal cual. Si uno casi sirve, en «Así se lo mandaría yo» déjalo como tú lo mandarías.',
    versiones: [
      { v: 'cercano', nombre: 'Cercano corto' },
      { v: 'detallado', nombre: 'Cercano con más detalle' },
      { v: 'cercanoHora', nombre: 'Cercano, pregunta la hora' },
    ],
  },
  aprobados: {
    varias: true, dictar: true, pedirEjemplo: true,
    sub: 'Tres mensajes para el mismo cliente, en desorden. Uno como el «cercano con más detalle» de la ronda 9; dos escritos a partir de los mensajes que ya aprobaste, con otras palabras y otra forma de empezar cada uno (lo que cambia va «marcado»). Toca «Lo mandaría» en todos los que mandarías tal cual. Si uno casi sirve, en «Así se lo mandaría yo» déjalo como tú lo mandarías.',
    versiones: [
      { v: 'detallado', nombre: 'Como el detallado de la 9' },
      { v: 'ejemplos', nombre: 'Desde tus aprobados (1)' },
      { v: 'ejemplos2', nombre: 'Desde tus aprobados (2)' },
    ],
  },
  orden: {
    varias: true, dictar: true, pedirEjemplo: true,
    sub: 'Cuatro casos, uno por tipo de cliente. Los tres mensajes dicen casi lo mismo; lo que cambia es el ORDEN: el monto al principio (como hasta hoy), el saludo y el trato antes del monto, o sin monto (va «marcado»). Toca «Lo mandaría» en todos los que mandarías tal cual.',
    versiones: [
      { v: 'control', nombre: 'Monto al principio' },
      { v: 'tratoPrimero', nombre: 'Trato antes del monto' },
      { v: 'sinMonto', nombre: 'Sin monto' },
    ],
  },
  suyo: {
    varias: true, dictar: true, pedirEjemplo: true,
    sub: 'Tres mensajes hechos a partir del que escribiste tú en la ronda 11, en desorden: uno es el tuyo tal cual y dos dicen lo mismo con otras palabras (lo que cambia va «marcado»). Toca «Lo mandaría» en todos los que mandarías. Si alguno lo cambiarías, en «Así se lo mandaría yo» déjalo como tú lo mandarías: eso fue lo que más ayudó.',
    versiones: [
      { v: 'suyo', nombre: 'Tu mensaje tal cual' },
      { v: 'suyo2', nombre: 'Con otras palabras (1)' },
      { v: 'suyo3', nombre: 'Con otras palabras (2)' },
    ],
  },
  // Ronda 13: sin barajar; cada mensaje dice qué día y qué ángulo es.
  gestor: {
    varias: true, dictar: true, pedirEjemplo: true, porDia: true,
    sub: 'El prompt nuevo, ya ordenado por secciones, con tus ejemplos y cinco ángulos. Cada caso muestra lo que el MISMO cliente recibiría tres días seguidos: cambia el ángulo y el cierre cada día (lo que cambia va «marcado»). Toca «Lo mandaría» en todos los que mandarías tal cual; si alguno lo cambiarías, déjalo en «Así se lo mandaría yo».',
    versiones: [
      { v: 'dia1', nombre: 'Día 1' },
      { v: 'dia2', nombre: 'Día 2' },
      { v: 'dia3', nombre: 'Día 3' },
    ],
  },
};

const [,, tipo, entrada, ronda, etiqueta, salida] = process.argv;
const T = TIPOS[tipo];
if (!T || !salida) throw new Error('Uso: armar-pagina-opciones.mjs <medidas|enfoques|estilos|cercanos|aprobados|orden|suyo|gestor> <pares.json> <ronda> <etiqueta> <salida.html>');
const d = JSON.parse(readFileSync(entrada, 'utf8'));
const dinero = n => '$' + Number(n).toLocaleString('en-US');
function fnv(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
// Orden balanceado: los casos recorren las seis permutaciones, así cada
// versión cae igual de seguido en A, B y C (barajar por caso con un hash
// dejó la misma versión en la A cuatro casos seguidos). La ronda solo
// decide por cuál permutación se empieza.
const PERMUTACIONES = [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]];
const orden = (lista, k) => PERMUTACIONES[(fnv(ronda) + k) % PERMUTACIONES.length].map(j => lista[j]);
const nombreAngulo = id => (ANGULOS.find(a => a.id === id) || {}).nombre || '';
const casos = d.pares.map((p, k) => {
  const vs = T.porDia ? T.versiones.map(m => m.v) : orden(T.versiones.map(m => m.v), k);
  for (const v of vs) if (!p[v] || !p[v].texto) throw new Error(`${p.id}: falta el texto de ${v}`);
  return { id: p.id, situacion: p.situacion, tipo: p.tipo, diaPago: p.diaPago,
    cliente: (p.trato ? p.trato + ' ' : '') + p.saludo, monto: dinero(p.monto),
    opciones: vs.map((v, j) => ({ letra: 'ABC'[j], v, texto: p[v].texto,
      ...(T.porDia ? { etiqueta: T.versiones[j].nombre + ' · ' + nombreAngulo(p[v].angulo) } : {}) })) };
});
const datos = { ronda, etiqueta, modelo: d.modelo, varias: T.varias, dictar: !!T.dictar, pedirEjemplo: !!T.pedirEjemplo, sub: T.sub, medidas: T.versiones, casos };
const plantilla = join(dirname(fileURLToPath(import.meta.url)), 'pagina-opciones.plantilla.html');
const html = readFileSync(plantilla, 'utf8').replace('/*DATOS*/null', JSON.stringify(datos).replace(/</g, '\\u003c'));
writeFileSync(salida, html);
console.log(casos.map(c => c.id + ':' + c.opciones.map(o => o.v).join('/')).join('  '));
