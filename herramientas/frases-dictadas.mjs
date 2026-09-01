#!/usr/bin/env node
// ---------------------------------------------------------------------
// frases-dictadas.mjs - una instruccion que trae la frase escrita deja
// de ser una instruccion y pasa a ser una plantilla.
//
// POR QUE EXISTE. APERTURAS_ESTILO_IA tenia ocho entradas y cinco
// llevaban la frase entre comillas ("Su cuenta, [Nombre]:",
// "Arrancando la semana,", "Hoy le toca su pago, [Nombre]"). El modelo
// las copiaba caracter por caracter, asi que ocho aperturas se leian
// como cinco plantillas -- y ninguna herramienta lo veia, porque todas
// miden el TAMANO del pool y el reparto del sorteo, no si la entrada
// dicta o describe. variedad-real daba verde: los ocho salian.
//
// Ya habia pasado antes con el mismo mecanismo (los cierres de estilo,
// el cierre del documento, los dos de negociacion). Esta es la cuarta,
// asi que se mide.
//
// VETAR NO ES DICTAR. Citar la formula que se prohibe es la unica forma
// de prohibirla, y es segura: el modelo no copia lo que se le acaba de
// vedar. Lo que si copia es la frase que se le pone de modelo. Se
// separan por lo que hay JUSTO ANTES de la comilla y no por el pool en
// que viven: en la misma linea conviven las dos.
//
// LA HEURISTICA SE EQUIVOCA HACIA EL LADO RUIDOSO a proposito. Un veto
// mal clasificado cuesta un vistazo; una frase dictada que se cuela
// cuesta meses de mensajes calcados.
// ---------------------------------------------------------------------
import * as N from '../www/ia-nucleo.js';
import * as G from '../www/ia-nucleo-neg.js';
import * as D from '../www/ia-nucleo-dir.js';

const FUENTES = [['ia-nucleo.js', N], ['ia-nucleo-neg.js', G], ['ia-nucleo-dir.js', D]];

// Exentos: prosa terminada, vetos, y el catalogo de lo que dice el
// CLIENTE (una objecion citada no es una frase que el gestor escriba).
const EXENTO = /EJEMPLO|CONTRAEJEMPLO|PROHIBID|FEWSHOT|FORMULAS|OBJECIONES|LIMITES/;

const CITA = /[\u201c\u201d\u00ab]([^\u201c\u201d\u00ab\u00bb\n]{2,120})[\u201c\u201d\u00bb]|"([^"\n]{2,120})"/g;

const VETO = /prohibid|nada de|no uses|no digas|no escribas|evita|nunca|relleno|reconozcas|en vez de|descartad|ojo con|no lo plantees|no abras|no rellenes|no te disculpes|no anuncies|se rechaza/i;

// Desde el inicio del RENGLON, no N caracteres atras: una lista de
// prohibiciones encadena diez comillas tras un solo "PROHIBIDAS".
const antesDe = (txt, i) => txt.slice(txt.lastIndexOf('\n', i) + 1, i);

function esFrase(t) {
  const limpio = t.replace(/\[[^\]]*\]/g, '').trim();
  if (!limpio) return false;
  if (/^[A-Z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1_ .-]+$/.test(limpio)) return false;
  return limpio.split(/\s+/).filter(Boolean).length >= 2;
}

function* textos(valor, ruta) {
  if (typeof valor === 'string') { yield [ruta, valor]; return; }
  if (Array.isArray(valor)) {
    for (let i = 0; i < valor.length; i++) yield* textos(valor[i], ruta + '[' + i + ']');
    return;
  }
  if (valor && typeof valor === 'object') {
    for (const k of Object.keys(valor)) {
      if (k === 'l' || k === 'v') continue;
      yield* textos(valor[k], ruta + '.' + k);
    }
  }
}

let problemas = 0, revisados = 0, vetados = 0;

for (const [archivo, mod] of FUENTES) {
  const dicta = [], vetos = [];
  for (const nombre of Object.keys(mod)) {
    if (EXENTO.test(nombre)) continue;
    const v = mod[nombre];
    if (typeof v === 'function') continue;
    for (const [ruta, txt] of textos(v, nombre)) {
      revisados++;
      CITA.lastIndex = 0;
      let m;
      while ((m = CITA.exec(txt))) {
        const dentro = m[1] !== undefined ? m[1] : (m[2] || '');
        if (!esFrase(dentro)) continue;
        (VETO.test(antesDe(txt, m.index)) ? vetos : dicta).push([ruta, dentro]);
      }
    }
  }
  vetados += vetos.length;
  console.log('\n-- ' + archivo + ' --  (' + vetos.length + ' citas de veto, correctas)');
  if (!dicta.length) { console.log('  OK  ninguna frase dictada'); continue; }
  for (const [ruta, frase] of dicta) {
    console.log('  X  ' + ruta + '\n       dicta: ' + frase);
    problemas++;
  }
}

console.log('\n' + revisados + ' textos revisados - ' + vetados + ' vetos - PROBLEMAS: ' + problemas);
if (problemas) {
  console.log('\nUna instruccion describe el MOVIMIENTO. En cuanto trae la frase');
  console.log('escrita, el modelo la copia y el pool deja de rotar de verdad.');
}
process.exit(problemas ? 1 : 0);
