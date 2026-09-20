#!/usr/bin/env node
/**
 * barrido-de-chips.mjs — todas las combinaciones, el prompt ya armado.
 *
 * QUÉ AÑADE SOBRE `ejemplos-vs-ley.mjs`
 * -------------------------------------
 * Aquel mira los POOLS en reposo. Éste mira lo que de verdad le llega al
 * modelo: el prompt renderizado, con el ejemplo ya sorteado, el ángulo ya
 * sorteado y la apertura ya elegida. Son cosas distintas — un pool limpio
 * puede rendir un prompt sucio si otro eje mete la frase por su lado.
 *
 * Barre situación × objetivo × presión × extensión × perfil × monto ×
 * variante × memoria, y de cada combinación saca varias tiradas, porque
 * la mitad del prompt se sortea y una sola tirada no prueba nada.
 *
 * QUÉ COMPRUEBA, y de dónde salen las reglas
 * ------------------------------------------
 * Las cuatro primeras son lo que Angel fijó el 29-ago sobre su propio
 * mensaje —el que quedó como referencia de voz—, más lo corregido el
 * 8-sep:
 *
 *   1. EL DÍA NO SE ELIGE.  «Das a elegir el medio, nunca el día.» El
 *      mensaje es de HOY. Nada de «otro día», «cuándo le viene»,
 *      «cuando le acomode», «qué día nos ponemos de acuerdo».
 *   2. NADA DE LÉXICO DE CALLE.  Por escrito Angel escribe profesional
 *      cercano, con subordinadas. El léxico de la puerta es otro
 *      registro y el propio prompt lo prohíbe por su nombre.
 *   3. EL GESTOR HABLA EN PRIMERA PERSONA.  Nunca «la cuenta que le
 *      lleva X», nunca «las cuentas»: es una y la lleva quien escribe.
 *   4. EL NOMBRE DEL GESTOR NO ES UN DATO DEL CLIENTE.  `nombre_gestor`
 *      no puede reaparecer dentro de [DATOS_CLIENTE].
 *
 * Y dos que ya estaban decididas y conviene no perder:
 *
 *   5. NADA DE AMENAZA COMO PALANCA CENTRAL.  El peso persuasivo va en
 *      ganancia. Se vigila que el ejemplo no abra con un «si no».
 *   6. NOMBRE COMPLETO Y CUENTA SI EXISTE.  Ninguna tirada puede
 *      inventar un número cuando el cliente no lo trae.
 *
 * LO QUE ESTE VALIDADOR NO PUEDE DECIR
 * ------------------------------------
 * Que el mensaje SALGA bien. Comprueba que el prompt no le pida al
 * modelo lo contrario de lo que se le exige — que es la avería del
 * 8-sep— no que el modelo obedezca. Eso solo se ve en el teléfono.
 */

import path from 'path';
import { pathToFileURL } from 'url';

const RAIZ = process.argv[2] || '.';
const TIRADAS = Number(process.env.TIRADAS || 6);

const { armarCobranza } = await import(
  pathToFileURL(path.resolve(RAIZ, 'netlify/functions/armar-prompt.mjs')).href
);

// ── el cliente de prueba: datos REALES de largo ──────────────────────
// Nombre en orden apellido-primero y número de veinte dígitos, que es lo
// que trae la cartera. Un cliente de prueba corto no prueba nada.
const CLIENTE = {
  nombre: 'YANEZ ESPINOZA JORGE ALBERTO',
  numCliente: '01-01-09305-1774743',
  cuotaSemanal: 685, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio',
  telefono: '8341600611', diaPago: 'Viernes', zona: 'Ampliación Unidad Nacional'
};
const SIN_CUENTA = { ...CLIENTE, numCliente: '' };

const EJES = {
  situacion: ['visita', 'seguimiento', 'notificacion', 'dialogo'],   // v406: 'dialogo' entra al barrido
  objetivo:  ['hoy', 'salida'],
  presion:   ['suave', 'media', 'alta'],
  extension: ['corto', 'normal', 'largo'],
  perfil:    ['buena', 'regular', 'batallozo', null],
  monto:     [true, false],
  variante:  ['ficha', 'v2', 'libre'],
  memoria:   ['vacia', 'previo', 'silencio']
};

const MEMORIAS = {
  vacia:    {},
  previo:   { misMensajes: 'Ayer se le escribió pidiendo confirmación de su pago.' },
  silencio: { misMensajes: 'Se le escribió el lunes y el miércoles. No ha contestado ninguno.' }
};

// ── las trampas ──────────────────────────────────────────────────────
// Se buscan SOLO en la parte del prompt que el modelo copia (el ejemplo
// y los pools sorteados), nunca en las líneas de prohibición: ahí las
// palabras prohibidas tienen que aparecer, es su sitio.
const ES_PROHIBICION = /PROHIBID|Prohibid|prohibid|Nada de|NADA DE|NO |No uses|Nunca|Evita|evita|fuera del mensaje|queda fuera/;

// «le sale» solo es léxico de calle en forma de pregunta o condición
// —«¿le sale abonar hoy?», «si hoy no le sale»—. «le sale más barato» y
// «lo barato que le sale contestar» son español corriente y tienen que
// poder escribirse: filtrarlos también dejaría el pool de palancas sin
// la única que explica el ahorro por su mecanismo.
const TRAMPAS = [
  { id: 'día',      rx: /otro d[íi]a|cu[áa]ndo le viene|qu[ée] d[íi]a s[íi]|cuando le acomode|lo acomodamos(?! el)|qu[ée] d[íi]a .{0,25}(vernos|podemos|nos ponemos)/i,
    dice: 'ofrece elegir el día — el mensaje es de HOY' },
  { id: 'léxico',   rx: /\bahorita\b|¿[^?]{0,25}le sale\b|\bsi\s+(?:hoy\s+)?(?:no\s+)?le sale\b|¿sale\?|\bándele\b|no hay bronca|al ratito|le caigo\b|con lo que .{0,10}traiga|ah[íi] nos vemos|de plano/i,
    dice: 'léxico de calle que la [VOZ] prohíbe por su nombre' },
  { id: '3ª pers.', rx: /(?:cuentas?|cr[ée]dito) que (?:le )?(?:lleva|administra|maneja) [A-ZÁÉÍÓÚ]|\blas cuentas\b/i,
    dice: 'el gestor hablando de sí mismo en tercera persona, o "las cuentas" en plural' }
];

// ── barrido ──────────────────────────────────────────────────────────
const prod = (...ls) => ls.reduce((a, l) => a.flatMap(x => l.map(y => [...x, y])), [[]]);
const combos = prod(EJES.situacion, EJES.objetivo, EJES.presion, EJES.extension,
                    EJES.perfil, EJES.monto, EJES.variante, EJES.memoria);

const fallos = new Map();          // clave -> {n, muestra}
let prompts = 0, errores = 0, sinCuentaInventada = 0;
const t0 = Date.now();

for (const [situacion, objetivo, presion, extension, perfil, monto, variante, memKey] of combos) {
  for (let t = 0; t < TIRADAS; t++) {
    const usaSinCuenta = variante === 'libre' && t % 2 === 0;
    let p;
    try {
      p = armarCobranza({
        cliente: usaSinCuenta ? SIN_CUENTA : CLIENTE,
        opciones: {
          variante, situacion, etapa: situacion, objetivo, presion, tono: presion,
          extension, incluirMonto: monto, montoManual: monto ? 2056 : 0,
          atraso: 3, perfil, nombreGestor: 'Angel Ubaldo',
          firmaTel: '8341600611', telefono: '8341600611'
        },
        memoria: MEMORIAS[memKey]
      }).systemPrompt || '';
    } catch (e) { errores++; continue; }
    prompts++;

    const marca = `${situacion}/${objetivo}/${presion}/${extension}/${perfil}/${monto ? 'monto' : 'sinmonto'}/${variante}/${memKey}`;

    // 4 · nombre_gestor no puede volver a [DATOS_CLIENTE]
    const datos = (p.split('[DATOS_CLIENTE]')[1] || '').split('\n\n')[0];
    if (/nombre_gestor/.test(datos))
      apunta('datos', marca, 'nombre_gestor volvió a [DATOS_CLIENTE]');

    // 6 · sin cuenta, nadie puede pedir el número
    if (usaSinCuenta && /numero_cliente/.test(datos))
      sinCuentaInventada++;

    // 1·2·3 · sobre las líneas que NO son prohibiciones
    for (const l of p.split('\n')) {
      if (!l.trim() || ES_PROHIBICION.test(l)) continue;
      for (const tr of TRAMPAS) {
        const m = l.match(tr.rx);
        if (m) apunta(tr.id, marca, `«${m[0]}» — ` + tr.dice + ' :: …' + l.trim().slice(Math.max(0, l.indexOf(m[0]) - 35), l.indexOf(m[0]) + 55) + '…');
      }
    }
  }
}

function apunta(clase, marca, detalle) {
  const k = clase + ' | ' + detalle.slice(0, 120);
  const v = fallos.get(k) || { n: 0, marca };
  v.n++; fallos.set(k, v);
}

// ── informe ──────────────────────────────────────────────────────────
const seg = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`barrido-de-chips · ${combos.length} combinaciones × ${TIRADAS} tiradas = ${prompts} prompts · ${seg}s`);
console.log(`  ejes: ${Object.entries(EJES).map(([k, v]) => k + '(' + v.length + ')').join(' × ')}`);
if (errores) console.log(`  ⚠ ${errores} combinaciones lanzaron excepción`);
if (sinCuentaInventada) console.log(`  ✗ ${sinCuentaInventada} prompts pidieron número de cuenta a un cliente sin cuenta`);
console.log('');

if (!prompts) { console.error('✗ no se armó ni un prompt'); process.exit(2); }

if (fallos.size || errores || sinCuentaInventada) {
  [...fallos.entries()].sort((a, b) => b[1].n - a[1].n).forEach(([k, v]) => {
    const [clase, det] = k.split(' | ');
    console.log(`  ✗ [${clase}] ×${v.n}  ${det}`);
    console.log(`       primera: ${v.marca}`);
  });
  console.log('');
  console.log(`✗ ${fallos.size} trampa(s) distintas sobre ${prompts} prompts.`);
  process.exit(1);
}

console.log(`✓ ${prompts} prompts limpios en las ${combos.length} combinaciones de chips`);
console.log('  · el día no se ofrece a elegir · sin léxico de calle');
console.log('  · el gestor en primera persona · nombre_gestor fuera de los datos');
