#!/usr/bin/env node
/**
 * presupuesto-del-mensaje.mjs — ¿cabe lo que se pide?
 *
 * POR QUÉ EXISTE
 * --------------
 * «Necesito los mensajes bien hechos y no tener que generar 6 hasta
 * encontrar uno decente.» — Angel, 8-sep.
 *
 * Los cinco mensajes de esa tarde traían saludo, identificación, el
 * monto y la petición. Nada más. Ni una palanca, ni un beneficio, cuando
 * el prompt pedía CUATRO ideas desarrolladas.
 *
 * No era azar. Eran dos bloques obligatorios describiendo el mismo
 * mensaje con cuentas distintas:
 *
 *   [EL ENCARGO]  recorrido (N partes) + palancas + beneficios,
 *                 y de cada palanca dice «necesita su propio espacio
 *                 desarrollado, no la enuncies de pasada».
 *   [CADENCIA]    «De cuatro a cinco frases, y ninguna que encadene
 *                 tres ideas seguidas.»
 *
 * Siete cosas que no se pueden comprimir, en cinco frases que no se
 * pueden encadenar. El modelo resuelve el imposible tirando lo que suena
 * opcional —las palancas y los beneficios, que van descritos como
 * «movimiento» y «materia/ángulo»— y conservando lo que va dicho en
 * imperativo y con sitio asignado: saludo, identificación, petición.
 *
 * Es la trampa de siempre de este archivo, contada en el propio código:
 * dos órdenes obligatorias sobre el mismo punto y nada que diga cuál
 * manda. Aquí la que gana es la más concreta, y la persuasión entera es
 * lo abstracto.
 *
 * QUÉ COMPRUEBA
 * -------------
 * Para cada banda y situación: partes del recorrido + palancas +
 * beneficios <= tope de frases de la CADENCIA. Si no cabe, falla.
 *
 * Y comprueba el sentido contrario: que no sobre tanto sitio que la
 * banda larga pida lo mismo que la normal — un chip que no cambia nada
 * es un chip roto, y ya pasó con la notificación.
 */

import path from 'path';
import { pathToFileURL } from 'url';

const RAIZ = process.argv[2] || '.';
const { armarCobranza } = await import(
  pathToFileURL(path.resolve(RAIZ, 'netlify/functions/armar-prompt.mjs')).href
);

const CLIENTE = {
  nombre: 'YANEZ ESPINOZA JORGE ALBERTO', numCliente: '01-01-09305-1774743',
  cuotaSemanal: 685, numeroPagos: 52, pagosRealizados: 9,
  fechaInicio: '2026-01-05', tipo: 'convenio', telefono: '8341600611', diaPago: 'Viernes'
};

// «De cuatro a cinco frases» -> 5
const PALABRA_NUM = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };

function topeFrases(prompt) {
  const m = prompt.match(/De (\w+) a (\w+) frases/i);
  if (!m) return null;
  return { min: PALABRA_NUM[m[1].toLowerCase()] ?? null, max: PALABRA_NUM[m[2].toLowerCase()] ?? null };
}

function pideEncargo(prompt) {
  // ── LA REGEX POR NOMBRE VOLVIÓ A MORDER (v356) ────────────────────
  // Sin anclar a principio de línea, esto casaba con la MENCIÓN de
  // [EL ENCARGO] dentro de la [LEY] —que es una referencia, no la
  // sección— y medía un recorrido de cero partes en las seis bandas.
  // Es el mismo fallo que documenta variedad-real: una pieza buscada
  // por su nombre deja de encontrarse en cuanto ese nombre aparece en
  // otro sitio. La sección empieza en su propio renglón; la mención,
  // nunca.
  const enc = (prompt.match(/^\[EL ENCARGO\]([\s\S]*?)\n\[/m) || [, ''])[1];
  // partes del recorrido: separadas por flecha
  const rec = (enc.match(/EN ESTE ORDEN[^:]*:([^\n]*)/) || [, ''])[1];
  const partes = rec ? rec.split('→').length : 0;
  const secPal = (enc.match(/palancas? con (?:las|la) que lo mueves[\s\S]*?(?=\n\nY esto es lo que|$)/) || [''])[0];
  const secBen = (enc.match(/lo que el cliente GANA[\s\S]*$/) || [''])[0];
  return {
    partes,
    palancas: (secPal.match(/^· /gm) || []).length,
    beneficios: (secBen.match(/^· /gm) || []).length
  };
}

const BANDAS = ['corto', 'normal', 'largo'];
const SITUACIONES = ['visita', 'seguimiento', 'dialogo'];   // v406: 'dialogo' entra al presupuesto
const TIRADAS = 30;

let fallos = 0;
const filas = [];

for (const situacion of SITUACIONES) {
  for (const extension of BANDAS) {
    let acc = { partes: 0, palancas: 0, beneficios: 0 }, tope = null, n = 0;
    for (let i = 0; i < TIRADAS; i++) {
      const p = armarCobranza({
        cliente: CLIENTE,
        opciones: {
          variante: 'v2', situacion, etapa: situacion, objetivo: 'hoy',
          presion: 'suave', extension, incluirMonto: true, montoManual: 2056,
          atraso: 3, perfil: 'regular', nombreGestor: 'Angel Ubaldo'
        }, memoria: {}
      }).systemPrompt;
      const q = pideEncargo(p);
      acc.partes += q.partes; acc.palancas += q.palancas; acc.beneficios += q.beneficios;
      tope = topeFrases(p) || tope; n++;
    }
    const partes = acc.partes / n, pal = acc.palancas / n, ben = acc.beneficios / n;
    const pide = partes + pal + ben;
    if (!tope || tope.max == null) { console.log(`✗ ${situacion}/${extension}: no encuentro el tope de frases en [CADENCIA]`); fallos++; continue; }
    const cabe = pide <= tope.max;
    if (!cabe) fallos++;
    filas.push({ situacion, extension, partes, pal, ben, pide, tope: tope.max, min: tope.min, cabe });
  }
}

console.log('presupuesto-del-mensaje · lo que [EL ENCARGO] pide vs lo que [CADENCIA] permite\n');
console.log('situación    banda    recorrido  palancas  benefic.  = PIDE   CADENCIA');
for (const f of filas) {
  const marca = f.cabe ? '✓' : `✗ sobran ${(f.pide - f.tope).toFixed(1)}`;
  console.log(
    `${f.situacion.padEnd(13)}${f.extension.padEnd(9)}` +
    `${f.partes.toFixed(1).padEnd(11)}${f.pal.toFixed(1).padEnd(10)}${f.ben.toFixed(1).padEnd(10)}` +
    `${f.pide.toFixed(1).padEnd(9)}${f.min}–${f.tope} frases   ${marca}`
  );
}

// Un chip que no cambia nada está roto: largo tiene que pedir más que normal.
for (const situacion of SITUACIONES) {
  const nor = filas.find(f => f.situacion === situacion && f.extension === 'normal');
  const lar = filas.find(f => f.situacion === situacion && f.extension === 'largo');
  if (nor && lar && lar.pide <= nor.pide) {
    console.log(`\n✗ ${situacion}: el chip Largo no pide más que Normal (${lar.pide} vs ${nor.pide}) — el chip no hace nada`);
    fallos++;
  }
}

console.log('');
if (fallos) {
  console.log(`✗ ${fallos} banda(s) piden más de lo que caben.`);
  console.log('  El modelo resuelve un presupuesto imposible tirando lo abstracto —las');
  console.log('  palancas y los beneficios— y conservando lo que va en imperativo. Por eso');
  console.log('  salen mensajes de saludo + identificación + monto + petición, sin argumento.');
  process.exit(1);
}
console.log('✓ en todas las bandas cabe lo que se pide');
