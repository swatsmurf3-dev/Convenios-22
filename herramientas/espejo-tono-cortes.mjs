// espejo-tono-cortes.mjs — v368
//
// Nace de la sesion del 9-sep con Angel: doce rondas leyendo mensajes
// reales para descubrir que el motor NO fallaba en producir el tono
// cortes, sino que obedecia la instruccion de producir el contrario.
//
// Tres clases de fallo, y las tres se repiten sin vigilancia:
//
//   1. LA CLAUSULA DE BENEFICIO. La juntura «al hacer X gana Y» entraba
//      por cuatro puertas —argumento, beneficio, palanca y esqueleto— y
//      encima la EXIGIA la capa de voz. Quitarla de una puerta no sirve
//      de nada: es la trampa de siempre de este archivo, una orden
//      concreta contra una prohibicion abstracta, y gana la concreta.
//
//   2. LAS AFIRMACIONES QUE EL CLIENTE PUEDE DESMENTIR. «Como cada
//      semana ando al pendiente de su cuenta», «sigue tratando con la
//      misma persona de siempre», «ando por su rumbo toda la semana».
//      Angel NO es quien lleva esas cuentas ni esta en Victoria todos
//      los dias (Jaumave son dos dias por semana, a dos horas). Una
//      afirmacion que se desmiente tumba la confianza que el mensaje
//      entero viene a construir.
//
//   3. LA SALIDA REGALADA. «Si hoy no puede, avíseme», «un no también
//      me sirve». Deshace justo lo que el mensaje viene a conseguir.
//
// Y ademas comprueba que el bloque de tono llegue de verdad a las cuatro
// combinaciones de voz, y que sus ejes ROTEN en vez de converger.

import {
  vozGestorIA, armarTonoCortesIA,
  ORIGEN_DATO_IA, FORMAS_ATRASO_IA, SALIDA_HOY_IA, ALTERNATIVAS_IA,
  MENCION_DIA_IA, CONCORDANCIA_IA, FORMULAS_QUEMADAS_PROHIBIDAS_IA,
  GESTOS_CORTESIA_IA, PETICIONES_IA, CIERRES_ESTILO_IA, FORMAS_IDENT_IA,
  ESQUELETOS_V2_IA, ESQUELETOS_PREVIO_V2_IA, ESQUELETOS_LARGOS_V2_IA,
  ESQUELETOS_CORTOS_V2_IA, ESQUELETOS_PREVIO_CORTOS_V2_IA,
  ESQUELETOS_PREVIO_LARGOS_V2_IA, INTERCAMBIO_PUEDO_IA
} from '../www/ia-nucleo.js';

// Sin acentos para comparar: los pools acentuan, pero una redaccion
// nueva puede no hacerlo y la regla tiene que cazar las dos.
const sinAcentos = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

let problemas = 0;
const mal = (que, det) => { console.log('  X  ' + que + (det ? '\n       ' + det : '')); problemas++; };
const ok  = txt => console.log('  \u2713 ' + txt);

// ── Los pools que se vigilan ────────────────────────────────────────
// Se excluye a proposito FORMULAS_QUEMADAS_PROHIBIDAS_IA: ahi las frases
// literales SON el contenido, igual que en FORMULAS_PROHIBIDAS_V2_IA.
const POOLS = {
  ORIGEN_DATO_IA, FORMAS_ATRASO_IA, SALIDA_HOY_IA, ALTERNATIVAS_IA,
  MENCION_DIA_IA, GESTOS_CORTESIA_IA, PETICIONES_IA, CIERRES_ESTILO_IA,
  FORMAS_IDENT_IA, INTERCAMBIO_PUEDO_IA,
  ESQUELETOS_V2_IA, ESQUELETOS_PREVIO_V2_IA, ESQUELETOS_LARGOS_V2_IA,
  ESQUELETOS_CORTOS_V2_IA, ESQUELETOS_PREVIO_CORTOS_V2_IA,
  ESQUELETOS_PREVIO_LARGOS_V2_IA
};

// ── 1 · La clausula de beneficio no se manda desde ningun sitio ──────
const BENEFICIO = [
  [/gana al resolver/i,                      'manda la clausula de beneficio'],
  [/argumento breve/i,                       'pide un argumento en el recorrido'],
  [/lo que le deja\b/i,                      'pide el beneficio en el recorrido'],
  [/encadena lo que se hace con lo que produce/i, 'exige explicar el mecanismo'],
  [/al (?:abonar|ponerse|pagar|liquidar)\w* (?:hoy|le|se)/i, 'trae la juntura «al hacer X…»'],
  [/(?:cuida|sostiene|mantiene) su historial/i, 'usa el historial como argumento']
];

console.log('\n-- 1 · la clausula de beneficio --');
let sucios = 0;
for (const [nombre, pool] of Object.entries(POOLS)) {
  for (const txt of [].concat(pool)) {
    const s = sinAcentos(typeof txt === 'string' ? txt : JSON.stringify(txt));
    for (const [rx, por] of BENEFICIO) {
      if (rx.test(s)) { mal(nombre, por + ' \u2192 ' + s.slice(0, 90)); sucios++; }
    }
  }
}
if (!sucios) ok('ningun pool manda ni ensena la clausula de beneficio');

// ── 2 · Afirmaciones que el cliente puede desmentir ──────────────────
const DESMENTIBLES = [
  [/misma persona de siempre/i,          'afirma continuidad de trato'],
  [/cada semana (?:andas|ando|estoy|estas) al pendiente/i, 'afirma una costumbre'],
  [/(?:toda|todita) la semana/i,         'afirma presencia que no es de hoy'],
  [/quien (?:lleva|lleve) su cuenta/i,   'se atribuye la titularidad del expediente'],
  [/siempre (?:paso|pasas|te atiende)/i, 'afirma permanencia']
];

console.log('\n-- 2 · afirmaciones desmentibles --');
let falsos = 0;
for (const [nombre, pool] of Object.entries(POOLS)) {
  for (const txt of [].concat(pool)) {
    const s = sinAcentos(typeof txt === 'string' ? txt : JSON.stringify(txt));
    for (const [rx, por] of DESMENTIBLES) {
      if (rx.test(s)) { mal(nombre, por + ' \u2192 ' + s.slice(0, 90)); falsos++; }
    }
  }
}
if (!falsos) ok('ningun pool afirma costumbre, permanencia ni titularidad');

// ── 3 · La salida no se regala, y las formulas quemadas no vuelven ───
const QUEMADAS = [
  [/tendria manera de/i,               'formula quemada'],
  [/dentro de sus posibilidades/i,     'formula quemada'],
  [/destinar un abono/i,               'formula quemada'],
  [/digame si le es posible/i,         'formula quemada'],
  [/un no tambien (?:es respuesta|te sirve)/i, 'regala la salida'],
  [/tambien (?:quieres|queremos) saberlo/i,    'regala la salida'],
  [/respuesta negativa tambien te sirve/i,      'regala la salida'],
  [/aunque sea una parte/i,            'vara baja gastada']
];

console.log('\n-- 3 · formulas quemadas y la salida regalada --');
let q = 0;
for (const [nombre, pool] of Object.entries(POOLS)) {
  for (const txt of [].concat(pool)) {
    const s = sinAcentos(typeof txt === 'string' ? txt : JSON.stringify(txt));
    for (const [rx, por] of QUEMADAS) {
      if (rx.test(s)) { mal(nombre, por + ' \u2192 ' + s.slice(0, 90)); q++; }
    }
  }
}
if (!q) ok('ninguna formula quemada viva en los pools');

// ── 4 · El bloque de tono llega a las cuatro combinaciones de voz ────
console.log('\n-- 4 · el bloque llega a la voz --');
for (const corta of [false, true]) {
  for (const previo of [false, true]) {
    const v = vozGestorIA({ corta, previo });
    const etq = 'corta=' + corta + ' previo=' + previo;
    if (!v.includes('Materia: de d\u00f3nde sale el dato')) mal(etq, 'sin el eje del origen del dato');
    else if (!v.includes('Materia: la cifra'))             mal(etq, 'sin el eje de la cifra');
    else if (!v.includes('Materia: el d\u00eda de la semana')) mal(etq, 'sin el eje del dia');
    else if (!v.includes(CONCORDANCIA_IA))                 mal(etq, 'sin la regla de concordancia');
    else if (!v.includes(FORMULAS_QUEMADAS_PROHIBIDAS_IA)) mal(etq, 'sin las formulas prohibidas');
    else if (v.includes('@GESTO@'))                        mal(etq, 'marca @GESTO@ sin sustituir');
    else ok(etq + ' \u2014 los cuatro ejes, la concordancia y los vetos');
  }
}

// ── 5 · Los ejes ROTAN, y el opcional a veces no esta ────────────────
// Con semilla propia: Math.random suelto no permite afirmar nada.
console.log('\n-- 5 · rotacion y ausencia --');
let semilla = 20260909;
const rnd = () => (semilla = (semilla * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

const N = 600, cuenta = {}, conSalida = [];
for (let i = 0; i < N; i++) {
  const b = armarTonoCortesIA({ gastados: [], corta: false, rnd });
  for (const l of b.split('\n')) cuenta[l] = (cuenta[l] || 0) + 1;
  conSalida.push(b.includes('Materia: lo que buscas hoy') || b.includes('Materia: lo que te ofreces a revisar'));
}
const top = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
const pico = top[1] / N;
if (pico > 0.30 && !top[0].startsWith(CONCORDANCIA_IA.slice(0, 20)) && !/PROHIBIDO adjetivarla/.test(top[0]))
  mal('rotacion', 'un valor ocupa el ' + Math.round(pico * 100) + '% \u2014 el umbral del motor es 30%');
else ok('ningun valor sorteado pasa del 30% en ' + N + ' tiradas');

const pres = conSalida.filter(Boolean).length / N;
if (pres > 0.85 || pres < 0.45)
  mal('ausencia', 'el eje opcional sale el ' + Math.round(pres * 100) + '% \u2014 se espera cerca de 2 de cada 3');
else ok('el eje opcional entra el ' + Math.round(pres * 100) + '% y falta el resto');

// La memoria tiene que empujar: un valor recien usado no repite enseguida.
const gastados = ORIGEN_DATO_IA.slice(0, ORIGEN_DATO_IA.length - 1);
let repite = 0;
for (let i = 0; i < 200; i++) {
  if (!armarTonoCortesIA({ gastados, corta: false, rnd }).includes(ORIGEN_DATO_IA[ORIGEN_DATO_IA.length - 1])) repite++;
}
if (repite) mal('memoria', 'con 10 de 11 gastados salio otro ' + repite + ' de 200 veces');
else ok('la memoria de gastados empuja al valor fresco');

// ── 6 · PRUEBA NEGATIVA ──────────────────────────────────────────────
// Un validador que nunca se ha visto fallar no es un validador. Se le da
// codigo roto a proposito y se confirma que lo caza.
console.log('\n-- 6 · prueba negativa --');
const ROTOS = [
  ['saludo \u2192 lo que gana al resolver \u2192 cierre', BENEFICIO],
  ['sigue tratando con la misma persona de siempre',  DESMENTIBLES],
  ['Preguntale si tendria manera de abonar hoy',      QUEMADAS]
];
let cazados = 0;
for (const [roto, reglas] of ROTOS) {
  if (reglas.some(([rx]) => rx.test(sinAcentos(roto)))) cazados++;
  else mal('prueba negativa', 'NO caza: ' + roto);
}
if (cazados === ROTOS.length) ok('las tres reglas cazan su codigo roto');

console.log('\n\u2550\u2550\u2550\u2550 PROBLEMAS: ' + problemas + ' \u2550\u2550\u2550\u2550');
if (problemas) {
  console.log('\nEl tono cortes no es una capa de adorno: es lo que Angel');
  console.log('reconoce al vuelo despues de leer treinta mensajes al dia.');
  console.log('En cuanto vuelve una de estas, el mensaje suena a generador.');
}
process.exit(problemas ? 1 : 0);
